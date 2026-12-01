"""Modul Antislop Copywriting untuk pembuatan, audit, dan perapian caption.

Menerapkan aturan inti antislop-copywriting (R-02, R-15, R-16, R-36) dan optimasi 3 platform:
- Nol em dash / en dash / double hyphen.
- Nol kosakata AI kosong & klise pembuka.
- Nol fakta karangan (hanya memakai teks transkrip, judul, dan nama channel nyata).
- Nol ALL CAPS shouting pada paragraf caption & nol spam hashtag lintas platform.
- Membedakan gaya draft dan hashtag aman untuk TikTok, Instagram Reels, dan YouTube Shorts.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

CREATOR_HANDLES_PATH = Path(__file__).resolve().parents[2] / "references" / "creator-handles.json"

_FORBIDDEN_PLATFORM_TAGS: dict[str, set[str]] = {
    "tiktok": {"#reels", "#igreels", "#instagramreels", "#reelsgaming", "#shorts", "#youtubeshorts"},
    "instagram": {"#tiktok", "#tiktokindonesia", "#tiktokgaming", "#fyp", "#fypage", "#shorts", "#youtubeshorts"},
    "youtube": {
        "#tiktok",
        "#tiktokindonesia",
        "#tiktokgaming",
        "#fyp",
        "#fypage",
        "#reels",
        "#igreels",
        "#instagramreels",
        "#reelsgaming",
    },
}

_PLATFORM_FALLBACK_TAGS: dict[str, tuple[str, ...]] = {
    "tiktok": ("#gamingindonesia", "#klipgaming", "#tiktokgaming"),
    "instagram": ("#gamingindonesia", "#klipgaming", "#reelsgaming"),
    "youtube": ("#gamingindonesia", "#klipgaming", "#shorts"),
    "default": ("#gamingindonesia", "#klipgaming", "#klip"),
}


def _normalize_platform(platform: str = "") -> str:
    plat = (platform or "").strip().lower()
    if plat == "reels":
        return "instagram"
    if plat == "shorts":
        return "youtube"
    if plat in ("tiktok", "instagram", "youtube"):
        return plat
    return ""


def _load_creator_handles() -> list[dict]:
    if not CREATOR_HANDLES_PATH.is_file():
        return []
    try:
        data = json.loads(CREATOR_HANDLES_PATH.read_text(encoding="utf-8-sig"))
        creators = data.get("creators") if isinstance(data, dict) else []
        return [c for c in creators if isinstance(c, dict)] if isinstance(creators, list) else []
    except Exception:
        return []


def resolve_creator_handle(channel: str = "", channel_handle: str = "", platform: str = "") -> str:
    """Cari @handle terverifikasi sesuai platform (tiktok/instagram/youtube) dari references/creator-handles.json."""
    plat = _normalize_platform(platform)

    ch_low = (channel or "").strip().lower()
    raw_h_low = (channel_handle or "").strip().lstrip("@").lower()

    for creator in _load_creator_handles():
        handles = creator.get("handles") or {}
        if not isinstance(handles, dict):
            continue
        all_h = {str(v).strip().lstrip("@").lower() for v in handles.values() if v}
        aliases = {str(creator.get("name") or "").strip().lower()} | {
            str(a).strip().lower() for a in (creator.get("aliases") or []) if a
        }
        matched = (raw_h_low and raw_h_low in all_h) or (
            ch_low and any(a and (a == ch_low or a in ch_low) for a in aliases)
        )
        if matched:
            chosen = handles.get(plat) or handles.get("youtube") or handles.get("tiktok") or handles.get("instagram")
            if chosen:
                return str(chosen).strip()
    return ""


def adapt_caption_handles_for_platform(text: str, platform: str, channel: str = "") -> str:
    """Ganti @handle kreator yang dikenal di caption agar cocok dengan akun resmi di platform tujuan."""
    if not text:
        return text
    plat = _normalize_platform(platform)
    if plat not in ("tiktok", "instagram", "youtube"):
        return text

    result = text
    for creator in _load_creator_handles():
        handles = creator.get("handles") or {}
        if not isinstance(handles, dict):
            continue
        target = str(handles.get(plat) or "").strip()
        if not target:
            continue
        known = {str(v).strip() for v in handles.values() if str(v).strip()}
        for h in sorted(known, key=len, reverse=True):
            if h == target:
                continue
            pattern = re.compile(rf"(?<!\w){re.escape(h)}(?![A-Za-z0-9._])", re.IGNORECASE)
            result = pattern.sub(target, result)
    return result


_AI_BUZZWORDS = (
    "unlock",
    "elevate",
    "empower",
    "delve",
    "showcase",
    "game-changer",
    "game changer",
    "next-level",
    "next level",
    "seamless",
    "cutting-edge",
    "revolutionary",
    "revolusioner",
    "tak tertandingi",
    "di era digital",
    "di zaman serba cepat",
)

_AI_OPENERS_AND_TROPES = (
    "honestly?",
    "let's be honest",
    "real talk",
    "here's the thing",
    "let's dive in",
    "without further ado",
    "read that again",
    "let that sink in",
    "the takeaway is simple",
    "tanpa basa-basi lagi",
    "simak selengkapnya",
    "baca lagi kalimat tadi",
)

_KEEP_UPPER_ACRONYMS = {
    "GTA",
    "GTAVI",
    "FPS",
    "NPC",
    "GPU",
    "CPU",
    "PC",
    "PS5",
    "POV",
    "GG",
    "AFK",
    "MVP",
    "HP",
    "ID",
    "IG",
    "YT",
    "TKP",
    "RTX",
    "DLSS",
}

_ALLCAPS_RUN_RE = re.compile(r"\b([A-Z]{3,}(?:\s+[A-Z]{3,}){2,})\b")
_NEG_PARALLEL_RE = re.compile(
    r"\b(bukan\s+(?:cuma|hanya)\b.{1,60}\btapi\s+juga\b|not\s+(?:just|only)\b.{1,60}\b(?:it's|but\s+also)\b)",
    re.IGNORECASE,
)


def audit_caption(text: str, platform: str = "") -> list[dict[str, str]]:
    """Kembalikan daftar temuan antislop-copywriting dan kesesuaian platform pada caption."""
    issues: list[dict[str, str]] = []
    raw = text or ""
    lowered = raw.lower()
    plat = _normalize_platform(platform)

    if "\u2014" in raw or "\u2013" in raw or " -- " in raw:
        issues.append(
            {
                "rule": "R-02",
                "message": "Hindari em dash atau tanda hubung ganda (--). Ganti dengan koma atau titik.",
            }
        )

    hit_buzz = [w for w in _AI_BUZZWORDS if re.search(rf"\b{re.escape(w)}\b", lowered)]
    if hit_buzz:
        issues.append(
            {
                "rule": "R-16",
                "message": f"Ada kata klise AI ({', '.join(hit_buzz[:3])}). Ganti dengan deskripsi kejadian yang spesifik.",
            }
        )

    hit_tropes = [p for p in _AI_OPENERS_AND_TROPES if p in lowered]
    if hit_tropes:
        issues.append(
            {
                "rule": "R-36",
                "message": f"Ada pembuka/penutup klise AI ({', '.join(hit_tropes[:2])}). Langsung masuk ke inti momen.",
            }
        )

    if _NEG_PARALLEL_RE.search(raw):
        issues.append(
            {
                "rule": "R-36",
                "message": "Pola 'bukan cuma X, tapi juga Y' terasa seperti template AI. Tulis langsung poin utamanya.",
            }
        )

    body_lines = [ln for ln in raw.splitlines() if not ln.strip().startswith("#")]
    body_text = "\n".join(body_lines).strip()
    if _ALLCAPS_RUN_RE.search(body_text):
        issues.append(
            {
                "rule": "R-36",
                "message": "Hindari beberapa kata HURUF BESAR beruntun untuk penekanan. Tulis dengan huruf normal agar lebih natural.",
            }
        )

    quote_pairs = len(re.findall(r'"[^"\n]{1,60}"', body_text))
    if quote_pairs >= 4:
        issues.append(
            {
                "rule": "R-36",
                "message": "Terlalu banyak tanda kutip. Simpan kutipan hanya untuk ucapan langsung dari video.",
            }
        )

    seen_handles: set[str] = set()
    for handle in re.findall(r"@[A-Za-z0-9._]{2,}", body_text):
        key = handle.lower()
        if key in seen_handles:
            issues.append(
                {
                    "rule": "COPY",
                    "message": f"Handle {handle} disebut lebih dari sekali. Cukup tag 1 kali secara natural.",
                }
            )
            break
        seen_handles.add(key)

    if plat == "tiktok" and len(body_text) > 240:
        issues.append(
            {
                "rule": "TT",
                "message": f"Caption TikTok {len(body_text)} karakter. Ringkas di bawah 240 karakter dan tahan punchline di video.",
            }
        )

    hashtags = re.findall(r"#[A-Za-z0-9_]+", raw)
    if len(hashtags) > 7:
        issues.append(
            {
                "rule": "R-36",
                "message": f"Terlalu banyak hashtag ({len(hashtags)}). Fokuskan di 4 sampai 5 hashtag yang paling relevan.",
            }
        )

    if plat:
        forbidden = _FORBIDDEN_PLATFORM_TAGS[plat]
        leaked = [tag for tag in hashtags if tag.lower() in forbidden]
        if leaked:
            issues.append(
                {
                    "rule": "PLAT",
                    "message": f"Hashtag {', '.join(leaked[:2])} kurang cocok untuk platform {plat}. Bersihkan agar sinyal algoritma tidak tercampur.",
                }
            )

    return issues


def _soften_allcaps_run(match: re.Match[str]) -> str:
    words = match.group(1).split()
    fixed = []
    for idx, w in enumerate(words):
        if w in _KEEP_UPPER_ACRONYMS:
            fixed.append(w)
        elif idx == 0:
            fixed.append(w.capitalize())
        else:
            fixed.append(w.lower())
    return " ".join(fixed)


def clean_caption(text: str, platform: str = "") -> str:
    """Rapikan caption mengikuti aturan antislop-copywriting dan kebersihan tag per platform."""
    lines = (text or "").replace("\r\n", "\n").split("\n")
    cleaned_lines: list[str] = []
    seen_body_handles: set[str] = set()
    plat = _normalize_platform(platform)
    forbidden = _FORBIDDEN_PLATFORM_TAGS.get(plat) if plat else None

    for line in lines:
        s = line.strip()
        if not s:
            cleaned_lines.append("")
            continue

        if s.startswith("#") and all(tok.startswith("#") for tok in s.split()):
            seen: list[str] = []
            for tag in s.split():
                tag_low = tag.lower()
                if forbidden and tag_low in forbidden:
                    continue
                if tag_low not in {t.lower() for t in seen}:
                    seen.append(tag)
            if seen:
                cleaned_lines.append(" ".join(seen[:5]))
            continue

        s = re.sub(r"\s*[\u2014\u2013]\s*", ", ", s)
        s = re.sub(r"\s+--\s+", ", ", s)

        for trope in _AI_OPENERS_AND_TROPES:
            s = re.sub(rf"(?i)\b{re.escape(trope)}[.!?,:\s]*", "", s)

        s = _ALLCAPS_RUN_RE.sub(_soften_allcaps_run, s)
        s = re.sub(r"\s{2,}", " ", s).strip()
        s = re.sub(r"\s+([,.!?])", r"\1", s)

        source_match = re.match(r"^Sumber:\s*(@[A-Za-z0-9._]{2,})\b", s, flags=re.IGNORECASE)
        if source_match and source_match.group(1).lower() in seen_body_handles:
            continue

        for h in re.findall(r"@[A-Za-z0-9._]{2,}", s):
            seen_body_handles.add(h.lower())

        cleaned_lines.append(s)

    result = "\n".join(cleaned_lines)
    result = re.sub(r"\n{3,}", "\n\n", result).strip()
    return result


def _slug_tag(name: str) -> str:
    clean = re.sub(r"[^A-Za-z0-9]+", "", name or "")
    return f"#{clean}" if len(clean) >= 3 else ""


def _format_handle(channel: str = "", channel_handle: str = "", platform: str = "") -> str:
    verified = resolve_creator_handle(channel=channel, channel_handle=channel_handle, platform=platform)
    if verified:
        return verified
    raw = (channel_handle or "").strip()
    if raw:
        clean = re.sub(r"[^A-Za-z0-9._]+", "", raw.lstrip("@"))
        if len(clean) >= 2:
            return f"@{clean}"
    clean_ch = re.sub(r"[^A-Za-z0-9._]+", "", channel or "")
    if len(clean_ch) >= 3 and channel not in ("Unggahan Manual", "Worker Laptop"):
        return f"@{clean_ch}"
    return ""


def build_antislop_caption(
    *,
    snippet: str,
    title: str,
    channel: str = "",
    channel_handle: str = "",
    platform: str = "",
    extra_hashtags: str = "",
) -> str:
    """Susun caption natural berbasis teks asli video dan karakter platform (tanpa mengarang fakta)."""
    plat = _normalize_platform(platform)
    base = clean_caption(snippet or title, platform=plat).rstrip(".!?")
    max_len = 155 if plat == "tiktok" else 190
    if len(base) > max_len:
        base = base[:max_len].rsplit(" ", 1)[0].rstrip(" ,;:")

    valid_channel = (
        channel.strip()
        if channel and channel.strip().lower() not in ("unggahan manual", "worker laptop")
        else ""
    )
    handle = _format_handle(valid_channel, channel_handle, platform=plat)

    body_parts: list[str] = []
    if plat == "tiktok":
        opener = f"{base} bareng {handle}." if (base and handle) else (f"{base}." if base else (f"Momen dari live {handle}." if handle else ""))
        if opener:
            body_parts.append(f"{opener} Kalian sadar di detik berapa?")
    elif plat == "instagram":
        opener = f"{base} di live {handle}." if (base and handle) else (f"{base}." if base else (f"Momen dari live {handle}." if handle else ""))
        if opener:
            body_parts.append(f"{opener} Kirim ke temen mabar yang reaksinya pasti sama.")
    elif plat == "youtube":
        context = f"Momen {handle}: {base}." if (base and handle) else (f"{base}." if base else (f"Cuplikan live {handle}." if handle else ""))
        if context:
            body_parts.append(context)
        if valid_channel and (not handle or valid_channel.lower() != handle.lstrip("@").lower()):
            body_parts.append(f"Channel: {valid_channel}")
    else:
        if base:
            body_parts.append(f"{base}.")
        if handle:
            if valid_channel and valid_channel.lower() != handle.lstrip("@").lower():
                body_parts.append(f"Sumber: {handle} ({valid_channel})")
            else:
                body_parts.append(f"Sumber: {handle}")
        elif valid_channel and valid_channel.lower() not in base.lower():
            body_parts.append(f"Sumber: {valid_channel}.")

    forbidden = _FORBIDDEN_PLATFORM_TAGS.get(plat) if plat else None
    tags: list[str] = []

    def _push_tag(raw_tag: str) -> None:
        tag = raw_tag.strip()
        if not tag.startswith("#"):
            return
        low = tag.lower()
        if forbidden and low in forbidden:
            return
        if low not in {t.lower() for t in tags}:
            tags.append(tag)

    ch_tag = _slug_tag(valid_channel)
    if ch_tag:
        _push_tag(ch_tag)
    for tok in re.findall(r"#[A-Za-z0-9_]+", extra_hashtags or ""):
        _push_tag(tok)
    for fallback in _PLATFORM_FALLBACK_TAGS.get(plat or "default", _PLATFORM_FALLBACK_TAGS["default"]):
        if len(tags) >= 5:
            break
        _push_tag(fallback)

    caption = "\n\n".join(part for part in body_parts if part)
    if tags:
        caption = f"{caption}\n\n{' '.join(tags[:5])}" if caption else " ".join(tags[:5])
    return clean_caption(caption, platform=plat)
