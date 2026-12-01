"""Pemantau status Live dan video terbaru channel YouTube (stdlib, tanpa API Key wajib).

Menggunakan dua sumber resmi dan ringan:
1. Halaman /channel/<UC...>/live untuk mendeteksi apakah channel sedang siaran langsung.
2. RSS Feed resmi YouTube (feeds/videos.xml?channel_id=...) untuk daftar VOD/video terbaru.
"""

from __future__ import annotations

import html
import json
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from typing import Any

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)
REQUEST_HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    "Cookie": "CONSENT=YES+cb.20210328-17-p0.en+FX+667",
}

_UC_RE = re.compile(r"\b(UC[A-Za-z0-9_-]{22})\b")
_HANDLE_RE = re.compile(r"youtube\.com/(@[A-Za-z0-9._-]+)", re.IGNORECASE)


class MonitorError(RuntimeError):
    pass


def _fetch_text(url: str, *, timeout: int = 15) -> str:
    req = urllib.request.Request(url, headers=REQUEST_HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        raise MonitorError(f"YouTube mengembalikan status {e.code} saat membaca {url}.") from e
    except urllib.error.URLError as e:
        raise MonitorError(f"Tidak bisa menghubungi YouTube: {getattr(e, 'reason', e)}") from e
    except TimeoutError as e:
        raise MonitorError("Koneksi ke YouTube melewati batas waktu.") from e


def _normalize_channel_input(raw: str) -> tuple[str, str]:
    """Kembalikan (url_untuk_resolve, handle_tebakan)."""
    s = (raw or "").strip()
    if not s:
        raise MonitorError("Masukkan URL channel, @handle, atau Channel ID (UC...) YouTube.")

    if re.fullmatch(r"UC[A-Za-z0-9_-]{22}", s):
        return f"https://www.youtube.com/channel/{s}", ""
    if s.startswith("@"):
        return f"https://www.youtube.com/{s}", s
    if not re.match(r"^https?://", s, re.IGNORECASE):
        if "youtube.com/" in s.lower():
            s = "https://" + s
        else:
            handle = s if s.startswith("@") else f"@{s}"
            return f"https://www.youtube.com/{handle}", handle

    m_handle = _HANDLE_RE.search(s)
    handle = m_handle.group(1) if m_handle else ""
    return s, handle


def resolve_youtube_channel(raw_input: str) -> dict[str, str]:
    """Resolve @handle / URL / UC ID menjadi channel_id, nama, handle, dan channel_url."""
    target_url, guessed_handle = _normalize_channel_input(raw_input)
    page = _fetch_text(target_url, timeout=15)

    channel_id = ""
    for pattern in (
        r'"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"',
        r'"browseId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"',
        r'"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"',
        r'<meta\s+itemprop="identifier"\s+content="(UC[A-Za-z0-9_-]{22})"',
        r'<meta\s+itemprop="channelId"\s+content="(UC[A-Za-z0-9_-]{22})"',
        r'https://www\.youtube\.com/channel/(UC[A-Za-z0-9_-]{22})',
    ):
        m = re.search(pattern, page)
        if m:
            channel_id = m.group(1)
            break

    if not channel_id:
        m_uc = _UC_RE.search(target_url)
        if m_uc:
            channel_id = m_uc.group(1)

    if not channel_id:
        raise MonitorError(
            "Channel YouTube tidak ditemukan. Gunakan link seperti https://www.youtube.com/@NamaChannel atau Channel ID (UC...)."
        )

    # Jika input berupa tautan video/VOD, ambil halaman channel resminya agar nama & handle akurat
    if "/watch" in target_url.lower() or "youtu.be/" in target_url.lower() or "/live/" in target_url.lower() or "/shorts/" in target_url.lower():
        try:
            page = _fetch_text(f"https://www.youtube.com/channel/{channel_id}", timeout=15)
        except MonitorError:
            pass

    name = ""
    for pattern in (
        r'<meta\s+property="og:title"\s+content="([^"]+)"',
        r'"channelMetadataRenderer"\s*:\s*\{\s*"title"\s*:\s*"([^"]+)"',
        r"<title>([^<]+)</title>",
    ):
        m = re.search(pattern, page)
        if m:
            candidate = html.unescape(m.group(1)).strip()
            candidate = re.sub(r"\s*-\s*YouTube$", "", candidate).strip()
            if candidate and candidate.lower() != "youtube":
                name = candidate
                break

    handle = guessed_handle
    if not handle:
        m_h = re.search(r'"vanityChannelUrl"\s*:\s*"https?://www\.youtube\.com/(@[^"]+)"', page)
        if m_h:
            handle = m_h.group(1)

    channel_url = (
        f"https://www.youtube.com/{handle}"
        if handle
        else f"https://www.youtube.com/channel/{channel_id}"
    )

    return {
        "channel_id": channel_id,
        "name": name or handle or channel_id,
        "handle": handle,
        "channel_url": channel_url,
    }


def fetch_rss_videos(channel_id: str, limit: int = 5) -> list[dict[str, str]]:
    """Ambil daftar video/VOD terbaru dari RSS Feed resmi YouTube (0 kuota)."""
    rss_url = f"https://www.youtube.com/feeds/videos.xml?channel_id={urllib.parse.quote(channel_id)}"
    xml_text = _fetch_text(rss_url, timeout=12)
    root = ET.fromstring(xml_text)
    ns = {
        "atom": "http://www.w3.org/2005/Atom",
        "yt": "http://www.youtube.com/xml/schemas/2015",
    }
    videos: list[dict[str, str]] = []
    for entry in root.findall("atom:entry", ns)[:limit]:
        vid_el = entry.find("yt:videoId", ns)
        title_el = entry.find("atom:title", ns)
        pub_el = entry.find("atom:published", ns)
        if vid_el is None or not (vid_el.text or "").strip():
            continue
        vid = vid_el.text.strip()
        videos.append(
            {
                "video_id": vid,
                "title": (title_el.text or "").strip() if title_el is not None else vid,
                "url": f"https://www.youtube.com/watch?v={vid}",
                "published_at": (pub_el.text or "").strip() if pub_el is not None else "",
                "thumbnail_url": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
            }
        )
    return videos


def check_channel_status(channel_id: str) -> dict[str, Any]:
    """Cek apakah channel sedang live sekarang + ambil 5 video terbaru via RSS."""
    live_page = _fetch_text(
        f"https://www.youtube.com/channel/{urllib.parse.quote(channel_id)}/live",
        timeout=15,
    )

    # Deteksi siaran langsung aktif di payload playerResponse YouTube
    is_live_now = bool(
        re.search(r'"isLiveNow"\s*:\s*true', live_page)
        or (
            re.search(r'"isLive"\s*:\s*true', live_page)
            and not re.search(r'"isLiveNow"\s*:\s*false', live_page)
            and not re.search(r'"liveStreamabilityRenderer"\s*:\s*\{[^}]*"offlineSlate"', live_page)
        )
    )

    live_video_id = ""
    live_title = ""
    live_url = ""
    live_thumbnail = ""

    if is_live_now:
        m_can = re.search(
            r'<link\s+rel="canonical"\s+href="https://www\.youtube\.com/watch\?v=([A-Za-z0-9_-]{11})"',
            live_page,
        )
        if m_can:
            live_video_id = m_can.group(1)
        else:
            m_vid = re.search(
                r'"videoDetails"\s*:\s*\{\s*"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"',
                live_page,
            )
            if m_vid:
                live_video_id = m_vid.group(1)

        if live_video_id:
            live_url = f"https://www.youtube.com/watch?v={live_video_id}"
            live_thumbnail = f"https://i.ytimg.com/vi/{live_video_id}/hqdefault.jpg"
            m_title = re.search(r'<meta\s+property="og:title"\s+content="([^"]+)"', live_page)
            if m_title:
                live_title = html.unescape(m_title.group(1)).strip()
            else:
                m_vt = re.search(r'"videoDetails"\s*:\s*\{[^}]*"title"\s*:\s*"([^"]+)"', live_page)
                if m_vt:
                    live_title = html.unescape(m_vt.group(1)).strip()
        else:
            is_live_now = False

    recent: list[dict[str, str]] = []
    try:
        recent = fetch_rss_videos(channel_id, limit=5)
    except Exception:
        recent = []

    return {
        "is_live": is_live_now,
        "live_video_id": live_video_id,
        "live_title": live_title,
        "live_url": live_url,
        "live_thumbnail": live_thumbnail,
        "recent_videos": recent,
    }


def send_live_webhook(webhook_url: str, *, channel_name: str, live_title: str, live_url: str) -> None:
    """Kirim notifikasi opsional ke Discord Webhook saat channel mulai live."""
    url = (webhook_url or "").strip()
    if not url:
        return
    payload = {
        "content": f"**{channel_name}** sedang LIVE di YouTube!\n{live_title}\n{live_url}"
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "AutoclipDesk/1.0"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10):
            pass
    except Exception:
        pass
