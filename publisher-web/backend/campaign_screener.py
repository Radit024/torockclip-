"""Parser brief campaign Motion Clip dan sinkronisasi resmi via Discord Bot API.

Mendukung dua jalur aman untuk VPS:
1. Ekstraksi otomatis dari teks pengumuman/brief campaign (paste manual atau webhook).
2. Sinkronisasi resmi via Discord Bot Token (Bot di server pribadi yang mem-Follow
   channel Announcement Motion Clip). Tidak memakai user token / self-bot.
"""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

USER_AGENT = "AutoclipDesk/1.0 (CampaignScreener)"

_URL_RE = re.compile(r"https?://[^\s<>)\]]+", re.IGNORECASE)
_YT_URL_RE = re.compile(
    r"https?://(?:www\.|m\.)?(?:youtube\.com|youtu\.be)/[^\s<>)\]]+",
    re.IGNORECASE,
)
_CAMPAIGN_LINK_RE = re.compile(
    r"https?://(?:www\.)?(?:discord\.com/channels|discord\.gg|whop\.com|forms\.gle|docs\.google\.com|notion\.so|motionclip[^\s/]*|linktr\.ee)[^\s<>)\]]*",
    re.IGNORECASE,
)
_HASHTAG_RE = re.compile(r"(?<!\w)(#[A-Za-z0-9_]{2,40})")
_HANDLE_RE = re.compile(r"(?<!\w)(@[A-Za-z0-9._]{2,40})")


class CampaignSyncError(RuntimeError):
    pass


def _clean_markdown(text: str) -> str:
    cleaned = re.sub(r"[*_`~>#]+", " ", text or "")
    cleaned = re.sub(r"<a?:[A-Za-z0-9_]+:\d+>", " ", cleaned)
    cleaned = re.sub(r"<[@#][!&]?\d+>", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip(" :-|•")


def _trim_url(url: str) -> str:
    return url.rstrip(".,;:!?)\"'`")


def _extract_value_by_patterns(text: str, patterns: tuple[str, ...]) -> str:
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE | re.MULTILINE)
        if m:
            val = _clean_markdown(m.group(1))
            if val:
                return val[:120]
    return ""


_GENERIC_HEADINGS = {
    "content information",
    "watermark",
    "tag discord",
    "social media",
    "hashtag",
    "content brief",
    "rules content",
    "rules",
    "update",
    "campaign detail",
    "performance & reward system",
    "optional",
}


def _extract_best_title(text: str, lines: list[str], fallback_title: str) -> str:
    # 1. Cari penyebutan eksplisit "campaign <nama>"
    m_camp = re.search(
        r"\bcampaign\s+([A-Za-z0-9][A-Za-z0-9 &+\-]{2,60}?)(?:\s+(?:ya|ini|berikut|di|mulai)\b|[.,!\n])",
        text,
        re.IGNORECASE,
    )
    if m_camp:
        cand = _clean_markdown(m_camp.group(1))
        if len(cand) >= 4 and cand.lower() not in ("detail", "brief", "baru", "motion clip", "motion klip"):
            return cand[:120]

    # 2. Cari baris judul pertama yang bukan header generik template Motion Klip
    for line in lines[:10]:
        if re.fullmatch(r"(?:@(?:everyone|here)|https?://\S+|\W+)", line, re.IGNORECASE):
            continue
        candidate = _clean_markdown(re.sub(r"https?://\S+", "", line))
        candidate = re.sub(r":[a-z0-9_]+:", "", candidate, flags=re.IGNORECASE).strip(" :-|•")
        candidate = re.sub(
            r"^(?:new\s+campaign|campaign\s+baru|bounty|campaign)\s*[:\-]?\s*",
            "",
            candidate,
            flags=re.IGNORECASE,
        ).strip()
        if not candidate or candidate.lower() in _GENERIC_HEADINGS:
            continue
        if candidate.lower().startswith(("wajib ", "akun discord", "kunjungi ", "scroll ", "gunakan ", "instagram:", "youtube:")):
            continue
        if len(candidate) >= 4:
            return candidate[:120]

    # 3. Fallback dari @handle YouTube + hashtag utama
    m_yt_handle = re.search(r"youtube\.com/(@[A-Za-z0-9._-]+)", text, re.IGNORECASE)
    if m_yt_handle:
        return f"Campaign {m_yt_handle.group(1)}"

    return _clean_markdown(fallback_title)[:120] or "Campaign Motion Clip"


def _extract_best_youtube_source(text: str) -> str:
    yt_urls = [_trim_url(u) for u in _YT_URL_RE.findall(text)]
    if not yt_urls:
        return ""
    # Prioritaskan URL setelah bagian "Bahan yang di Clip" jika ada
    m_bahan = re.search(
        r"bahan\s+yang\s+di\s*clip[\s\S]{0,240}?(https?://(?:www\.|m\.)?(?:youtube\.com|youtu\.be)/[^\s<>)\]]+)",
        text,
        re.IGNORECASE,
    )
    if m_bahan:
        return _trim_url(m_bahan.group(1))
    # Prioritaskan tautan channel (@handle atau /channel/UC...) dibanding video panduan /shorts/
    for u in yt_urls:
        if re.search(r"youtube\.com/(?:@|channel/|c/)", u, re.IGNORECASE):
            return u
    # Hindari link panduan watermark jika ada link YouTube lain
    for u in yt_urls:
        if "/shorts/" not in u.lower():
            return u
    return yt_urls[0]


def parse_campaign_brief(raw_text: str, *, fallback_title: str = "") -> dict[str, Any]:
    """Ekstrak field terstruktur dari teks pengumuman campaign Discord Motion Clip."""
    text = (raw_text or "").strip()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    title = _extract_best_title(text, lines, fallback_title)

    tarif = _extract_value_by_patterns(
        text,
        (
            r"(?:tarif|rate|payout\s*rate|bayaran|reward|komisi)\s*[:\-]\s*([^\n]{2,80})",
            r"((?:Rp\.?\s*[\d.,]+\s*(?:rb|k|ribu|jt)?|\$\s*[\d.,]+)\s*(?:/|per)\s*(?:[\d.,]+\s*[kK]?|1\s*[kK]|1[.,]?000|1000)\s*(?:views?|tayangan|penayangan)?)",
            r"((?:Rp\.?\s*[\d.,]+\s*(?:rb|k|ribu|jt)?|\$\s*[\d.,]+)\s*/\s*(?:1k|1000|k)\b)",
        ),
    )
    cpm = _extract_value_by_patterns(
        text,
        (
            r"\b((?:CPM|RPM)\s*[:\-]?\s*(?:Rp\.?\s*)?[\d.,]+(?:\s*(?:rb|k|/\s*1k))?)",
        ),
    )
    if tarif and cpm and cpm.lower() not in tarif.lower():
        payout_rate = f"{tarif} ({cpm})"
    else:
        payout_rate = tarif or cpm

    min_views = _extract_value_by_patterns(
        text,
        (
            r"(?:min(?:imal|\.)?\s*views?(?:\s+untuk\s+payout)?|minimum\s*views?|syarat\s*views?|min\s*tayangan)\s*[:\-]\s*([^\n,|]{2,60})",
            r"(?:minimal|min\.?)\s+([\d.,]+\s*(?:k|rb|ribu|jt|m)?\s*views?)",
        ),
    )

    max_payout = _extract_value_by_patterns(
        text,
        (
            r"(?:maks(?:imal|\.)?\s*claim|max(?:imal|\.)?\s*(?:claim|payout|reward|cap|earning|pendapatan)|cap\s*per\s*(?:clip|video|kreator|user))\s*[:\-]\s*([^\n,|]{2,70})",
        ),
    )

    budget_info = _extract_value_by_patterns(
        text,
        (
            r"(?:total\s*budget|budget|pool|prize\s*pool|kuota\s*budget|sisa\s*budget)\s*[:\-]\s*([^\n]{2,80})",
        ),
    )

    deadline = _extract_value_by_patterns(
        text,
        (
            r"(?:deadline|berakhir|ends?|tutup|batas\s*waktu|periode|sampai)\s*[:\-]\s*([^\n]{2,70})",
            r"(mulai\s+tanggal\s+[^\n.]{4,70})",
        ),
    )

    lower = text.lower()
    platform_line = _extract_value_by_patterns(text, (r"platform\s*[:\-]\s*([^\n]{2,100})",)).lower()
    plat_scope = platform_line or lower
    platforms: list[str] = []
    if any(k in plat_scope for k in ("tiktok", "tik tok", "tt ")):
        platforms.append("tiktok")
    if any(k in plat_scope for k in ("instagram", "reels", "ig reels", "ig ")):
        platforms.append("instagram")
    if any(k in plat_scope for k in ("youtube shorts", "yt shorts", "shorts")) or (
        platform_line and "youtube" in platform_line
    ):
        platforms.append("youtube")
    if not platforms:
        platforms = ["tiktok", "instagram"]

    all_urls = [_trim_url(u) for u in _URL_RE.findall(text)]
    campaign_urls = [_trim_url(u) for u in _CAMPAIGN_LINK_RE.findall(text)]
    drive_urls = [u for u in all_urls if "drive.google.com" in u.lower()]

    source_url = _extract_best_youtube_source(text)
    campaign_url = ""
    if campaign_urls:
        campaign_url = campaign_urls[0]
    elif drive_urls:
        campaign_url = drive_urls[0]
    else:
        for u in all_urls:
            if u != source_url:
                campaign_url = u
                break

    # Ekstrak aturan penting yang paling dicari clipper (hapus URL dulu agar @handle di link YouTube tidak ikut sebagai tag)
    text_no_urls = _URL_RE.sub(" ", text)
    req_parts: list[str] = []
    hashtags = list(dict.fromkeys(_HASHTAG_RE.findall(text_no_urls)))[:8]
    if hashtags:
        req_parts.append("Hashtag berurutan: " + " ".join(hashtags))

    m_server_tag = re.search(
        r'(?:tag\s+discord|server\s+tag)[^\n"]{0,40}"([A-Za-z0-9_-]{2,16})"',
        text,
        re.IGNORECASE,
    )
    if m_server_tag:
        req_parts.append(f'Tag Discord wajib: "{m_server_tag.group(1)}"')

    handles = [
        h for h in dict.fromkeys(_HANDLE_RE.findall(text_no_urls))
        if h.lower() not in ("@everyone", "@here")
    ][:4]
    if handles:
        req_parts.append("Tag: " + " ".join(handles))

    if "watermark" in lower:
        req_parts.append("Wajib Template Watermark resmi")
    if re.search(r"(?:template\s+3\s*detik|video\s+3\s*detik\s+template)", lower):
        req_parts.append("Wajib video template 3 detik di akhir video")

    dur_match = re.search(
        r"(?:durasi|duration|min(?:imal|\.)?\s*durasi)\s*[:\-]?\s*([^\n,|]{2,40})",
        text_no_urls,
        re.IGNORECASE,
    )
    if dur_match:
        dur_val = _clean_markdown(dur_match.group(1))
        if dur_val and not dur_val.lower().startswith("lengkap"):
            req_parts.append("Durasi: " + dur_val)

    m_pay = re.search(r"metode\s+pembayaran\s*[:\-]\s*([^\n]{2,50})", text, re.IGNORECASE)
    if m_pay:
        req_parts.append("Pembayaran: " + _clean_markdown(m_pay.group(1)))

    if "#ad" in lower or "disclosure" in lower or "paid partnership" in lower:
        req_parts.append("Wajib label #ad / disclosure")

    requirements = " | ".join(req_parts)
    if not requirements and len(lines) > 1:
        body_lines = [
            _clean_markdown(re.sub(r"https?://\S+", "", ln))
            for ln in lines[1:6]
            if not re.fullmatch(r"https?://\S+", ln)
        ]
        body_lines = [b for b in body_lines if len(b) >= 6]
        requirements = " | ".join(body_lines[:2])[:260]

    status = "active"
    if any(k in lower for k in ("[closed]", "campaign closed", "campaign berakhir", "budget habis tutup", "sudah tutup", "ended")):
        status = "closed"

    return {
        "title": title,
        "status": status,
        "payout_rate": payout_rate,
        "min_views": min_views,
        "max_payout": max_payout,
        "budget_info": budget_info,
        "platforms": platforms,
        "requirements": requirements[:450],
        "deadline": deadline,
        "source_url": source_url,
        "campaign_url": campaign_url,
        "raw_brief": text[:4000],
    }


def _flatten_discord_message(msg: dict[str, Any]) -> tuple[str, str]:
    """Gabungkan konten teks + embeds dari satu pesan Discord Bot API."""
    parts: list[str] = []
    content = str(msg.get("content") or "").strip()
    if content:
        parts.append(content)

    fallback_title = ""
    for emb in msg.get("embeds") or []:
        if not isinstance(emb, dict):
            continue
        emb_title = str(emb.get("title") or "").strip()
        if emb_title:
            if not fallback_title:
                fallback_title = emb_title
            parts.append(emb_title)
        emb_desc = str(emb.get("description") or "").strip()
        if emb_desc:
            parts.append(emb_desc)
        emb_url = str(emb.get("url") or "").strip()
        if emb_url:
            parts.append(emb_url)
        for field in emb.get("fields") or []:
            if not isinstance(field, dict):
                continue
            fname = str(field.get("name") or "").strip()
            fval = str(field.get("value") or "").strip()
            if fname and fval:
                parts.append(f"{fname}: {fval}")
            elif fval:
                parts.append(fval)

    return "\n".join(parts).strip(), fallback_title


def fetch_discord_channel_campaigns(
    *,
    bot_token: str,
    channel_id: str,
    limit: int = 20,
) -> list[dict[str, Any]]:
    """Ambil pesan campaign terbaru dari channel server pribadi via Discord Bot API resmi."""
    token = (bot_token or "").strip()
    chan = re.sub(r"\D+", "", (channel_id or "").strip())
    if not token:
        raise CampaignSyncError(
            "Discord Bot Token belum diisi. Tambahkan token bot resmi di menu Pengaturan atau variabel DISCORD_BOT_TOKEN di VPS."
        )
    if not chan:
        raise CampaignSyncError(
            "Channel ID Discord belum diisi. Masukkan ID channel tujuan Follow di menu Pengaturan."
        )

    # Pastikan selalu memakai skema Bot resmi (bukan user token)
    if token.lower().startswith("bot "):
        auth_header = token
    else:
        auth_header = f"Bot {token}"

    safe_limit = max(1, min(int(limit), 50))
    url = f"https://discord.com/api/v10/channels/{urllib.parse.quote(chan)}/messages?limit={safe_limit}"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": auth_header,
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8", "replace")
            payload = json.loads(raw)
    except urllib.error.HTTPError as e:
        if e.code == 401:
            raise CampaignSyncError(
                "Discord Bot Token ditolak (401). Pastikan token bot valid dan masih aktif di Discord Developer Portal."
            ) from e
        if e.code == 403:
            raise CampaignSyncError(
                "Bot tidak punya izin membaca channel ini (403). Pastikan bot sudah masuk server dan punya izin View Channel + Read Message History."
            ) from e
        if e.code == 404:
            raise CampaignSyncError(
                "Channel Discord tidak ditemukan (404). Periksa kembali Channel ID di Pengaturan."
            ) from e
        raise CampaignSyncError(f"Discord API mengembalikan status {e.code}.") from e
    except urllib.error.URLError as e:
        raise CampaignSyncError(f"Tidak bisa menghubungi Discord API: {getattr(e, 'reason', e)}") from e
    except Exception as e:
        raise CampaignSyncError(f"Gagal membaca pesan Discord: {e}") from e

    if not isinstance(payload, list):
        return []

    campaigns: list[dict[str, Any]] = []
    for msg in payload:
        if not isinstance(msg, dict):
            continue
        msg_id = str(msg.get("id") or "").strip()
        if not msg_id:
            continue
        combined, fallback_title = _flatten_discord_message(msg)
        if len(combined) < 15:
            continue
        parsed = parse_campaign_brief(combined, fallback_title=fallback_title)
        guild_id = str(msg.get("guild_id") or "").strip()
        if not parsed["campaign_url"] and guild_id:
            parsed["campaign_url"] = f"https://discord.com/channels/{guild_id}/{chan}/{msg_id}"
        parsed["external_message_id"] = f"discord:{chan}:{msg_id}"
        parsed["source_channel"] = "Discord Motion Clip"
        campaigns.append(parsed)

    return campaigns
