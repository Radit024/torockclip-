"""Modul Antislop Copywriting untuk pembuatan, audit, dan perapian caption.

Menerapkan aturan inti antislop-copywriting (R-02, R-15, R-16, R-36):
- Nol em dash / en dash / double hyphen.
- Nol kosakata AI kosong & klise pembuka.
- Nol fakta karangan (hanya memakai teks transkrip, judul, dan nama channel nyata).
- Nol ALL CAPS shouting pada paragraf caption & nol spam hashtag berlebihan.
"""

from __future__ import annotations

import re
from typing import Any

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


def audit_caption(text: str) -> list[dict[str, str]]:
    """Kembalikan daftar temuan antislop-copywriting pada caption."""
    issues: list[dict[str, str]] = []
    raw = text or ""
    lowered = raw.lower()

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

    # Cek paragraf body (abaikan baris hashtag)
    body_lines = [ln for ln in raw.splitlines() if not ln.strip().startswith("#")]
    body_text = "\n".join(body_lines)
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

    hashtags = re.findall(r"#[A-Za-z0-9_]+", raw)
    if len(hashtags) > 7:
        issues.append(
            {
                "rule": "R-36",
                "message": f"Terlalu banyak hashtag ({len(hashtags)}). Fokuskan di 4 sampai 5 hashtag yang paling relevan.",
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


def clean_caption(text: str) -> str:
    """Rapikan caption mengikuti aturan antislop-copywriting tanpa mengarang fakta baru."""
    lines = (text or "").replace("\r\n", "\n").split("\n")
    cleaned_lines: list[str] = []

    for line in lines:
        s = line.strip()
        if not s:
            cleaned_lines.append("")
            continue

        # Baris hashtag: rapikan dan batasi maksimal 5 hashtag fokus
        if s.startswith("#") and all(tok.startswith("#") for tok in s.split()):
            seen: list[str] = []
            for tag in s.split():
                if tag.lower() not in {t.lower() for t in seen}:
                    seen.append(tag)
            cleaned_lines.append(" ".join(seen[:5]))
            continue

        # R-02: ganti em dash / en dash / double hyphen menjadi koma atau titik
        s = re.sub(r"\s*[\u2014\u2013]\s*", ", ", s)
        s = re.sub(r"\s+--\s+", ", ", s)

        # Hapus klise pembuka/penutup AI
        for trope in _AI_OPENERS_AND_TROPES:
            s = re.sub(rf"(?i)\b{re.escape(trope)}[.!?,:\s]*", "", s)

        # Turunkan deretan ALL CAPS shouting menjadi huruf normal
        s = _ALLCAPS_RUN_RE.sub(_soften_allcaps_run, s)

        # Rapikan spasi ganda
        s = re.sub(r"\s{2,}", " ", s).strip()
        s = re.sub(r"\s+([,.!?])", r"\1", s)
        cleaned_lines.append(s)

    result = "\n".join(cleaned_lines)
    result = re.sub(r"\n{3,}", "\n\n", result).strip()
    return result


def _slug_tag(name: str) -> str:
    clean = re.sub(r"[^A-Za-z0-9]+", "", name or "")
    return f"#{clean}" if len(clean) >= 3 else ""


def _format_handle(channel: str = "", channel_handle: str = "") -> str:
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
    extra_hashtags: str = "",
) -> str:
    """Susun caption natural berbasis teks asli video (tanpa mengarang fakta)."""
    base = clean_caption(snippet or title)
    if len(base) > 190:
        cut = base[:190].rsplit(" ", 1)[0].rstrip(" ,;:")
        base = f"{cut}."

    body_parts: list[str] = []
    if base:
        body_parts.append(base)
    handle = _format_handle(channel, channel_handle)
    if handle:
        if channel and channel.lower() not in (handle.lstrip("@").lower(), "unggahan manual", "worker laptop"):
            body_parts.append(f"Sumber: {handle} ({channel})")
        else:
            body_parts.append(f"Sumber: {handle}")
    elif channel and channel.lower() not in base.lower() and channel not in ("Unggahan Manual", "Worker Laptop"):
        body_parts.append(f"Sumber: {channel}.")

    tags: list[str] = []
    ch_tag = _slug_tag(channel)
    if ch_tag:
        tags.append(ch_tag)
    for tok in re.findall(r"#[A-Za-z0-9_]+", extra_hashtags or ""):
        if tok.lower() not in {t.lower() for t in tags}:
            tags.append(tok)
    for fallback in ("#klip", "#reels", "#tiktokindonesia"):
        if len(tags) >= 5:
            break
        if fallback.lower() not in {t.lower() for t in tags}:
            tags.append(fallback)

    caption = "\n\n".join(part for part in body_parts if part)
    if tags:
        caption = f"{caption}\n\n{' '.join(tags[:5])}" if caption else " ".join(tags[:5])
    return clean_caption(caption)
