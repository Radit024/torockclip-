"""Pemindai klip lokal d:\\Autoclip\\projects dan penyimpanan file unggahan manual."""

from __future__ import annotations

import json
import re
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .antislop_copy import adapt_caption_handles_for_platform, resolve_creator_handle
from .config import PROJECTS_DIR, UPLOAD_DIR, ensure_dirs


def _resolve_platform_handles(channel: str) -> dict[str, str]:
    handles: dict[str, str] = {}
    for plat in ("tiktok", "instagram", "youtube"):
        h = resolve_creator_handle(channel=channel, platform=plat)
        if h:
            handles[plat] = h
    return handles


def _parse_captions_md(md_path: Path) -> dict[str, dict[str, str]]:
    """Parse captions.md untuk memetakan nama file video ke judul & caption per platform."""
    if not md_path.is_file():
        return {}
    text = md_path.read_text(encoding="utf-8", errors="replace")
    sections = re.split(r"(?m)^##\s+", text)
    mapping: dict[str, dict[str, str]] = {}
    for sec in sections[1:]:
        video_m = re.search(r"\*\*Video:\*\*\s*`([^`]+)`", sec)
        if not video_m:
            continue
        video_file = Path(video_m.group(1).strip()).name
        title_m = re.search(r"\*\*Judul[^*]*:\*\*\s*\n`([^`]+)`", sec)
        heading = sec.splitlines()[0].strip() if sec.splitlines() else ""

        shared_caption = ""
        tiktok_caption = ""
        instagram_caption = ""
        youtube_caption = ""

        for m in re.finditer(
            r"(?:\*\*([^*]+?):?\*\*|###\s+([^\n]+))\s*\n+```(?:\w+)?\n([\s\S]*?)```",
            sec,
        ):
            label = (m.group(1) or m.group(2) or "").strip().lower()
            body = m.group(3).strip()
            if not body:
                continue
            has_tt = "tiktok" in label
            has_ig = "instagram" in label or "reels" in label or re.search(r"\big\b", label) is not None
            has_yt = "youtube" in label or "shorts" in label
            if has_tt and not has_ig and not has_yt:
                tiktok_caption = body
            elif has_ig and not has_tt and not has_yt:
                instagram_caption = body
            elif has_yt and not has_tt and not has_ig:
                youtube_caption = body
            elif not shared_caption:
                shared_caption = body

        if not shared_caption and not tiktok_caption and not instagram_caption and not youtube_caption:
            first_m = re.search(r"```(?:\w+)?\n([\s\S]*?)```", sec)
            if first_m:
                shared_caption = first_m.group(1).strip()

        base_caption = shared_caption or tiktok_caption or instagram_caption or youtube_caption
        mapping[video_file] = {
            "title": (title_m.group(1).strip() if title_m else heading),
            "caption": base_caption,
            "tiktok_caption": tiktok_caption or adapt_caption_handles_for_platform(base_caption, "tiktok"),
            "instagram_caption": instagram_caption or adapt_caption_handles_for_platform(base_caption, "instagram"),
            "youtube_caption": youtube_caption or adapt_caption_handles_for_platform(base_caption, "youtube"),
        }
    return mapping


def _find_matching_cover(video_path: Path) -> Path | None:
    stem = video_path.stem
    parent = video_path.parent
    candidates = [
        parent / f"{stem}.cover.png",
        parent / f"{stem}_cover.png",
        parent / f"{stem}.png",
        parent / f"{stem}.jpg",
        parent / f"{stem}.jpeg",
    ]
    for cand in candidates:
        if cand.is_file():
            return cand
    return None


def _read_props_metadata(video_path: Path) -> dict[str, Any]:
    props_path = video_path.parent / f"{video_path.stem}.props.json"
    if not props_path.is_file():
        return {}
    try:
        data = json.loads(props_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _human_title_from_filename(filename: str) -> str:
    stem = Path(filename).stem
    stem = re.sub(r"^clip-\d+[-_]*", "", stem, flags=re.IGNORECASE)
    return stem.replace("-", " ").replace("_", " ").strip().title() or Path(filename).stem


def _detect_project_channel(project_dir: Path, fallback: str) -> str:
    """Deteksi nama channel YouTube dari source.json di root proyek atau subfolder seg*."""
    candidates = [project_dir / "source.json"]
    if project_dir.is_dir():
        candidates.extend(sorted(project_dir.glob("seg*/source.json")))
    for cand in candidates:
        if not cand.is_file():
            continue
        try:
            data = json.loads(cand.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                name = str(data.get("uploader") or data.get("channel") or "").strip()
                if name:
                    return name
        except Exception:
            continue
    return fallback


def list_local_clips() -> list[dict[str, Any]]:
    """Daftar semua klip hasil render di folder projects/ (mengabaikan file source mentah)."""
    if not PROJECTS_DIR.is_dir():
        return []

    caption_cache: dict[Path, dict[str, dict[str, str]]] = {}
    channel_cache: dict[str, str] = {}
    items: list[dict[str, Any]] = []

    for mp4 in sorted(
        PROJECTS_DIR.rglob("*.mp4"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    ):
        name_lower = mp4.name.lower()
        if name_lower.startswith("source"):
            continue
        rel = mp4.relative_to(PROJECTS_DIR).as_posix()
        parts = rel.split("/")
        project_id = parts[0] if parts else "lokal"
        folder_name = parts[1] if len(parts) > 2 else ""

        if project_id not in channel_cache:
            channel_cache[project_id] = _detect_project_channel(
                PROJECTS_DIR / project_id, project_id
            )
        channel_name = channel_cache[project_id]

        captions_md = mp4.parent / "captions.md"
        if captions_md not in caption_cache:
            caption_cache[captions_md] = _parse_captions_md(captions_md)
        meta_md = caption_cache[captions_md].get(mp4.name, {})
        props = _read_props_metadata(mp4)

        cover = _find_matching_cover(mp4)
        cover_rel = cover.relative_to(PROJECTS_DIR).as_posix() if cover else ""
        stat = mp4.stat()

        duration_sec = None
        if isinstance(props.get("durationInSeconds"), (int, float)):
            duration_sec = float(props["durationInSeconds"])
        elif isinstance(props.get("durationSec"), (int, float)):
            duration_sec = float(props["durationSec"])

        title = (
            meta_md.get("title")
            or str(props.get("hookText") or props.get("title") or "").strip()
            or _human_title_from_filename(mp4.name)
        )
        caption = meta_md.get("caption") or ""
        tiktok_caption = meta_md.get("tiktok_caption") or caption
        instagram_caption = meta_md.get("instagram_caption") or caption
        youtube_caption = meta_md.get("youtube_caption") or caption

        items.append(
            {
                "id": f"local:{rel}",
                "source_type": "local",
                "project_id": project_id,
                "channel": channel_name,
                "folder": folder_name,
                "filename": mp4.name,
                "rel_path": rel,
                "size_bytes": stat.st_size,
                "duration_sec": duration_sec,
                "modified_at": datetime.fromtimestamp(
                    stat.st_mtime, tz=timezone.utc
                ).isoformat(),
                "title": title,
                "caption": caption,
                "tiktok_caption": tiktok_caption,
                "instagram_caption": instagram_caption,
                "youtube_caption": youtube_caption,
                "creator_handles": _resolve_platform_handles(channel_name),
                "video_url": f"/api/media/local?path={urllib.parse.quote(rel)}",
                "cover_url": (
                    f"/api/media/local?path={urllib.parse.quote(cover_rel)}"
                    if cover_rel
                    else ""
                ),
                "cover_rel_path": cover_rel,
            }
        )
    return items


def list_uploaded_clips() -> list[dict[str, Any]]:
    ensure_dirs()
    items: list[dict[str, Any]] = []
    for mp4 in sorted(
        UPLOAD_DIR.glob("*.mp4"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    ):
        stat = mp4.stat()
        cover = _find_matching_cover(mp4)
        meta: dict[str, Any] = {}
        meta_path = mp4.parent / f"{mp4.stem}.meta.json"
        if meta_path.is_file():
            try:
                loaded = json.loads(meta_path.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    meta = loaded
            except Exception:
                meta = {}
        channel_name = (
            str(meta.get("channel") or meta.get("project_label") or "").strip()
            or "Unggahan Manual"
        )
        items.append(
            {
                "id": f"upload:{mp4.name}",
                "source_type": "upload",
                "project_id": str(meta.get("project_label") or "Unggahan / Worker"),
                "channel": channel_name,
                "folder": "uploads",
                "filename": mp4.name,
                "rel_path": mp4.name,
                "size_bytes": stat.st_size,
                "duration_sec": meta.get("duration_sec"),
                "modified_at": datetime.fromtimestamp(
                    stat.st_mtime, tz=timezone.utc
                ).isoformat(),
                "title": str(meta.get("title") or "").strip()
                or _human_title_from_filename(mp4.name),
                "caption": str(meta.get("caption") or "").strip(),
                "tiktok_caption": str(meta.get("tiktok_caption") or meta.get("caption") or "").strip(),
                "instagram_caption": str(meta.get("instagram_caption") or meta.get("caption") or "").strip(),
                "youtube_caption": str(meta.get("youtube_caption") or meta.get("caption") or "").strip(),
                "creator_handles": _resolve_platform_handles(channel_name),
                "video_url": f"/api/media/upload/{urllib.parse.quote(mp4.name)}",
                "cover_url": (
                    f"/api/media/upload/{urllib.parse.quote(cover.name)}"
                    if cover
                    else ""
                ),
                "cover_rel_path": cover.name if cover else "",
            }
        )
    return items


def resolve_local_media(rel_path: str) -> Path | None:
    if not rel_path or not PROJECTS_DIR.is_dir():
        return None
    target = (PROJECTS_DIR / rel_path).resolve()
    try:
        if not target.is_relative_to(PROJECTS_DIR):
            return None
    except ValueError:
        return None
    return target if target.is_file() else None


def resolve_uploaded_media(filename: str) -> Path | None:
    ensure_dirs()
    clean = Path(filename).name
    target = (UPLOAD_DIR / clean).resolve()
    try:
        if not target.is_relative_to(UPLOAD_DIR):
            return None
    except ValueError:
        return None
    return target if target.is_file() else None
