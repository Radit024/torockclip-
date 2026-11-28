#!/usr/bin/env python3
"""Bridge CLI untuk merender klip dari clips.json + transcript.json memakai Remotion.

Tahap hybrid:
  1. Memotong segmen klip secara cepat dengan FFmpeg (h264_nvenc / libx264) tanpa burn-in subtitle,
     lalu menyimpannya di remotion-studio/public/clips/ agar Remotion hanya membaca segmen pendek.
  2. Mengonversi word-level timestamps dari work/transcript.json ke format Caption Remotion.
  3. Menyertakan array `effects` (meme_popup, zoom_punch, shake, freeze_dramatic, flash_filter, sfx_only)
     dari clips.json lalu menjalankan `npx.cmd remotion render AutoclipShort`.

Contoh:
  D:\\Autoclip\\.venv\\Scripts\\python.exe D:\\Autoclip\\remotion_render.py projects/demo/clips.json --transcript projects/demo/work/transcript.json --out projects/demo/clips-remotion
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

WORKSPACE = Path(__file__).resolve().parent
STUDIO_DIR = WORKSPACE / "remotion-studio"
PUBLIC_CLIPS_DIR = STUDIO_DIR / "public" / "clips"


def _slugify(text: str, max_len: int = 40) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    return (slug[:max_len].rstrip("-")) or "clip"


def _ensure_bin(name: str) -> str:
    found = shutil.which(name)
    if not found and sys.platform == "win32":
        import winreg

        parts: list[str] = []
        for root, subkey in (
            (winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
            (winreg.HKEY_CURRENT_USER, r"Environment"),
        ):
            try:
                with winreg.OpenKey(root, subkey) as k:
                    val, _ = winreg.QueryValueEx(k, "Path")
                    parts.append(val)
            except OSError:
                pass
        if parts:
            os.environ["PATH"] = ";".join(parts) + ";" + os.environ.get("PATH", "")
            found = shutil.which(name)
    if not found:
        raise SystemExit(f"[error] '{name}' tidak ditemukan di PATH.")
    return found


def _has_nvenc(ffmpeg: str) -> bool:
    res = subprocess.run(
        [
            ffmpeg,
            "-hide_banner",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=256x256:d=0.1",
            "-c:v",
            "h264_nvenc",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
    )
    return res.returncode == 0


def _stage_trimmed_clip(
    ffmpeg: str,
    source_video: Path,
    staged_path: Path,
    start: float,
    dur: float,
    use_nvenc: bool,
) -> None:
    staged_path.parent.mkdir(parents=True, exist_ok=True)
    vcodec = (
        ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "19", "-pix_fmt", "yuv420p"]
        if use_nvenc
        else ["-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p"]
    )
    cmd = [
        ffmpeg,
        "-y",
        "-v",
        "error",
        "-ss",
        f"{start:.3f}",
        "-t",
        f"{dur:.3f}",
        "-i",
        str(source_video),
        *vcodec,
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-af",
        "loudnorm=I=-14:TP=-1.5:LRA=11",
        "-movflags",
        "+faststart",
        str(staged_path),
    ]
    subprocess.run(cmd, check=True)


def _extract_clip_captions(
    words: list[dict[str, Any]],
    start: float,
    end: float,
    speaker_ranges: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    ranges = speaker_ranges or []
    for w in words:
        if w["end"] <= start or w["start"] >= end:
            continue
        rel_s = max(0.0, w["start"] - start)
        rel_e = max(rel_s + 0.08, min(end, w["end"]) - start)
        mid = (rel_s + rel_e) / 2.0
        speaker = "host"
        for sr in ranges:
            if float(sr["start"]) <= mid < float(sr["end"]):
                speaker = str(sr["speaker"])
                break
        s_ms = int(round(rel_s * 1000))
        e_ms = max(s_ms + 80, int(round(rel_e * 1000)))
        out.append(
            {
                "text": str(w["w"]).strip(),
                "startMs": s_ms,
                "endMs": e_ms,
                "timestampMs": (s_ms + e_ms) // 2,
                "confidence": None,
                "speaker": speaker,
            }
        )
    return out


def main() -> None:
    ap = argparse.ArgumentParser(
        description="Render clips.json + meme effects memakai Remotion Studio"
    )
    ap.add_argument("clips_json", help="Path ke clips.json")
    ap.add_argument("--transcript", help="Path ke work/transcript.json")
    ap.add_argument("--out", required=True, help="Folder output video hasil Remotion")
    ap.add_argument("--clip-id", help="Render hanya 1 clip id tertentu (mis. 01)")
    ap.add_argument("--fps", type=int, default=30, help="FPS output (default: 30)")
    ap.add_argument(
        "--thumbnail",
        action="store_true",
        help="(Alias legacy) Cover kini dirender otomatis untuk tiap klip; gunakan --no-cover untuk menonaktifkan",
    )
    ap.add_argument(
        "--no-cover",
        action="store_true",
        help="Matikan pembuatan cover PNG otomatis per klip",
    )
    ap.add_argument(
        "--cover-only",
        action="store_true",
        help="Hanya render cover PNG (tanpa render ulang MP4 penuh)",
    )
    ap.add_argument(
        "--stage-only",
        action="store_true",
        help="Hanya siapkan klip & props JSON tanpa langsung render MP4",
    )
    args = ap.parse_args()

    ffmpeg = _ensure_bin("ffmpeg")
    npx = shutil.which("npx.cmd") or _ensure_bin("npx")

    cfg_path = Path(args.clips_json).resolve()
    cfg = json.loads(cfg_path.read_text(encoding="utf-8-sig"))

    video_path = Path(cfg["video"])
    if not video_path.is_absolute():
        video_path = (cfg_path.parent / video_path).resolve()
    if not video_path.is_file():
        raise SystemExit(f"[error] Video sumber tidak ditemukan: {video_path}")

    words: list[dict[str, Any]] = []
    if args.transcript:
        tr = json.loads(Path(args.transcript).resolve().read_text(encoding="utf-8-sig"))
        words = tr.get("words", [])

    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    style = cfg.get("style", {})
    use_nvenc = _has_nvenc(ffmpeg)
    summary_lines = [f"# Paket Upload TikTok / Shorts — {video_path.name}\n"]
    captions_md_lines = [f"# Caption Siap Upload — {video_path.name}\n", "---\n"]

    for idx, clip in enumerate(cfg.get("clips", []), 1):
        cid = str(clip.get("id", f"{idx:02d}"))
        if args.clip_id and cid != args.clip_id:
            continue

        title = clip.get("title", f"Clip {cid}")
        slug = _slugify(title)
        start = float(clip["start"])
        end = float(clip["end"])
        dur = max(1.0, end - start)
        reframe = clip.get("reframe", "auto")
        aspect = "16:9" if reframe == "horizontal" else "9:16"
        focus_x = float(clip.get("focus_x", 0.5))

        staged_name = f"clip-{cid}_{slug}.mp4"
        staged_file = PUBLIC_CLIPS_DIR / staged_name
        if not (args.cover_only and staged_file.is_file()):
            print(
                f"[remotion] [{cid}] Staging segmen ({start:.1f}s -> {end:.1f}s) ke {staged_name} ...",
                flush=True,
            )
            _stage_trimmed_clip(ffmpeg, video_path, staged_file, start, dur, use_nvenc)

        if isinstance(clip.get("custom_captions"), list):
            captions = clip["custom_captions"]
        elif clip.get("captions", True) is not False:
            captions = _extract_clip_captions(words, start, end, clip.get("speaker_ranges"))
        else:
            captions = []
        camera_segments = clip.get("camera_segments", [])
        effects = clip.get("effects", [])
        props = {
            "title": title,
            "videoSrc": f"clips/{staged_name}",
            "durationInSeconds": round(dur, 3),
            "fps": args.fps,
            "aspect": aspect,
            "trimBeforeSeconds": 0,
            "focusX": focus_x,
            "hook": clip.get("hook", ""),
            "hookDurationSeconds": float(clip.get("hook_duration", 0 if not clip.get("hook") else 3.2)),
            "accentColor": style.get("accent", "#FFD43B"),
            "uppercase": bool(style.get("uppercase", True)),
            "captionStyle": style.get("caption_style", "classic"),
            "captionPosition": style.get("position", "bottom"),
            "speakerStyles": style.get("speaker_styles", {}),
            "showProgressBar": bool(style.get("progress_bar", True)),
            "watermark": str(clip.get("watermark", style.get("watermark", ""))),
            **({"facecamRect": clip["facecam_rect"]} if clip.get("facecam_rect") else {}),
            "cameraSegments": camera_segments,
            "bgmTracks": clip.get("bgm_tracks", []),
            "captions": captions,
            "effects": effects,
        }

        props_file = out_dir / f"clip-{cid}_{slug}.props.json"
        props_file.write_text(json.dumps(props, indent=2, ensure_ascii=False), encoding="utf-8")

        if args.stage_only:
            print(f"[remotion] [{cid}] Props siap -> {props_file}", flush=True)
            continue

        out_mp4 = out_dir / f"clip-{cid}_{slug}.mp4"
        if not args.cover_only:
            print(f"[remotion] [{cid}] Rendering MP4 dengan Remotion -> {out_mp4.name} ...", flush=True)
            subprocess.run(
                [
                    npx,
                    "remotion",
                    "render",
                    "AutoclipShort",
                    str(out_mp4),
                    f"--props={props_file}",
                ],
                cwd=str(STUDIO_DIR),
                check=True,
            )

        out_png: Path | None = None
        if not args.no_cover:
            cover_cfg = clip.get("cover", {}) if isinstance(clip.get("cover"), dict) else {}
            if "at" in cover_cfg:
                frame_at = float(cover_cfg["at"])
            else:
                peak_eff = next(
                    (e for e in effects if e.get("type") in ("zoom_punch", "shake", "freeze_dramatic")),
                    None,
                )
                frame_at = float(peak_eff["at"]) + 0.25 if peak_eff else min(dur * 0.45, max(1.0, dur - 1.0))
            frame_at = max(0.2, min(dur - 0.2, frame_at))

            active_cam = next(
                (seg for seg in camera_segments if float(seg["start"]) <= frame_at < float(seg["end"])),
                {},
            )
            thumb_props: dict[str, Any] = {
                "videoSrc": f"clips/{staged_name}",
                "frameAtSeconds": round(frame_at, 3),
                "fps": args.fps,
                "mode": cover_cfg.get("mode") or active_cam.get("mode", "closeup"),
                "focusX": float(cover_cfg.get("focusX", active_cam.get("focusX", focus_x))),
                "focusY": float(cover_cfg.get("focusY", active_cam.get("focusY", 0.54))),
                "zoom": float(cover_cfg.get("zoom", active_cam.get("zoom", 1.15))),
                "topFocusX": float(cover_cfg.get("topFocusX", active_cam.get("topFocusX", 0.5))),
                "topFocusY": float(cover_cfg.get("topFocusY", active_cam.get("topFocusY", 0.54))),
                "topZoom": float(cover_cfg.get("topZoom", active_cam.get("topZoom", 2.0))),
                "bottomFocusX": float(cover_cfg.get("bottomFocusX", active_cam.get("bottomFocusX", 0.78))),
                "bottomFocusY": float(cover_cfg.get("bottomFocusY", active_cam.get("bottomFocusY", 0.54))),
                "bottomZoom": float(cover_cfg.get("bottomZoom", active_cam.get("bottomZoom", 2.0))),
                "headline": str(cover_cfg.get("headline") or clip.get("hook") or title),
                "subline": str(cover_cfg.get("subline", "")),
                "accentColor": str(cover_cfg.get("accent_color", "#FFD43B")),
                "glowColor": str(cover_cfg.get("glow_color", "#000000")),
                "italic": bool(cover_cfg.get("italic", style.get("caption_style") == "wielino")),
                **({"facecamRect": clip["facecam_rect"]} if clip.get("facecam_rect") else {}),
            }
            if "text_y" in cover_cfg:
                thumb_props["textY"] = float(cover_cfg["text_y"])

            thumb_props_file = out_dir / f"clip-{cid}_{slug}_cover.props.json"
            thumb_props_file.write_text(
                json.dumps(thumb_props, indent=2, ensure_ascii=False), encoding="utf-8"
            )
            out_png = out_dir / f"clip-{cid}_{slug}_cover.png"
            print(f"[remotion] [{cid}] Rendering Cover PNG (@{frame_at:.1f}s) -> {out_png.name} ...", flush=True)
            subprocess.run(
                [
                    npx,
                    "remotion",
                    "still",
                    "AutoclipThumbnail",
                    str(out_png),
                    f"--props={thumb_props_file}",
                ],
                cwd=str(STUDIO_DIR),
                check=True,
            )

        summary_lines.append(
            f"## Clip {cid} — {title}\n"
            f"- **Video:** `{out_mp4}`\n"
            f"- **Cover:** `{out_png}`\n"
            f"- **Durasi:** `{dur:.1f} detik`\n"
            f"- **Caption Siap Upload:**\n  > {clip.get('caption') or '-'}\n"
        )
        cap_body = str(clip.get("caption") or "").strip()
        if cap_body:
            cover_line = f"**Cover:** `{out_png.name}`\n" if out_png else ""
            captions_md_lines.append(
                f"## Clip {cid} — {title}\n"
                f"**Video:** `{out_mp4.name}`\n"
                f"{cover_line}\n"
                f"**Judul YouTube Shorts:**\n"
                f"`{title}`\n\n"
                f"**Caption TikTok / Reels:**\n"
                f"```\n{cap_body}\n```\n\n---\n"
            )

    summary_file = out_dir / "upload_pack.md"
    summary_file.write_text("\n".join(summary_lines), encoding="utf-8")
    if len(captions_md_lines) > 2:
        captions_file = out_dir / "captions.md"
        captions_file.write_text("\n".join(captions_md_lines), encoding="utf-8")
    print(f"[remotion] Selesai -> {out_dir} (ringkasan: {summary_file.name})", flush=True)


if __name__ == "__main__":
    main()
