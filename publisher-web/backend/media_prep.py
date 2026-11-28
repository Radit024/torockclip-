"""Utilitas persiapan media sebelum dikirim ke aggregator (WoopSocial / Upload-Post).

TikTok Content Posting API dan WoopSocial tidak menyediakan field file thumbnail
terpisah untuk TikTok dan Instagram Reels: keduanya mengambil frame pertama (0 ms)
dari file video. Menyisipkan gambar cover selama ~0,16 detik di awal salinan
sementara MP4 membuat cover tampil otomatis di grid profil TikTok dan Instagram
tanpa mengubah file klip asli di disk.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Any

from .config import DATA_DIR, ensure_dirs


def _find_bin(name: str) -> str:
    found = shutil.which(name)
    if not found:
        raise RuntimeError(
            f"Program '{name}' tidak ditemukan di PATH. Pastikan FFmpeg terpasang untuk menyisipkan cover."
        )
    return found


def _probe_video(video_path: Path) -> dict[str, Any]:
    ffprobe = _find_bin("ffprobe")
    out = subprocess.check_output(
        [
            ffprobe,
            "-v",
            "error",
            "-show_entries",
            "stream=codec_type,width,height,r_frame_rate,sample_rate,channels",
            "-of",
            "json",
            str(video_path),
        ],
        text=True,
        timeout=20,
    )
    data = json.loads(out)
    streams = data.get("streams") or []
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), {})
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    width = int(v_stream.get("width") or 1080)
    height = int(v_stream.get("height") or 1920)
    rate_str = str(v_stream.get("r_frame_rate") or "30/1")
    fps = 30.0
    try:
        if "/" in rate_str:
            num, den = rate_str.split("/", 1)
            fps = float(num) / max(float(den), 1.0)
        else:
            fps = float(rate_str)
    except ValueError:
        fps = 30.0
    fps = max(24.0, min(60.0, round(fps, 3)))

    has_audio = a_stream is not None
    sample_rate = int((a_stream or {}).get("sample_rate") or 48000)
    channels = int((a_stream or {}).get("channels") or 2)
    channel_layout = "mono" if channels == 1 else "stereo"

    return {
        "width": width,
        "height": height,
        "fps": fps,
        "has_audio": has_audio,
        "sample_rate": sample_rate,
        "channel_layout": channel_layout,
    }


def _run_ffmpeg_cover_prepend(
    ffmpeg_bin: str,
    *,
    video_path: Path,
    cover_path: Path,
    out_path: Path,
    meta: dict[str, Any],
    duration_sec: float,
    use_nvenc: bool,
) -> subprocess.CompletedProcess[str]:
    w = meta["width"]
    h = meta["height"]
    fps = meta["fps"]
    v_encoder = (
        ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "24"]
        if use_nvenc
        else ["-c:v", "libx264", "-preset", "veryfast", "-crf", "22"]
    )

    if meta["has_audio"]:
        sr = meta["sample_rate"]
        cl = meta["channel_layout"]
        filter_complex = (
            f"[0:v]scale={w}:{h}:force_original_aspect_ratio=decrease,"
            f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},format=yuv420p[cv];"
            f"[2:v]scale={w}:{h}:force_original_aspect_ratio=decrease,"
            f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},format=yuv420p[mv];"
            f"[1:a]aformat=sample_rates={sr}:channel_layouts={cl}[ca];"
            f"[2:a]aformat=sample_rates={sr}:channel_layouts={cl}[ma];"
            f"[cv][ca][mv][ma]concat=n=2:v=1:a=1[v][a]"
        )
        cmd = [
            ffmpeg_bin,
            "-y",
            "-v",
            "error",
            "-loop",
            "1",
            "-t",
            f"{duration_sec:.2f}",
            "-i",
            str(cover_path),
            "-f",
            "lavfi",
            "-t",
            f"{duration_sec:.2f}",
            "-i",
            f"anullsrc=r={sr}:cl={cl}",
            "-i",
            str(video_path),
            "-filter_complex",
            filter_complex,
            "-map",
            "[v]",
            "-map",
            "[a]",
            *v_encoder,
            "-c:a",
            "aac",
            "-b:a",
            "160k",
            "-movflags",
            "+faststart",
            str(out_path),
        ]
    else:
        filter_complex = (
            f"[0:v]scale={w}:{h}:force_original_aspect_ratio=decrease,"
            f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},format=yuv420p[cv];"
            f"[1:v]scale={w}:{h}:force_original_aspect_ratio=decrease,"
            f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},format=yuv420p[mv];"
            f"[cv][mv]concat=n=2:v=1:a=0[v]"
        )
        cmd = [
            ffmpeg_bin,
            "-y",
            "-v",
            "error",
            "-loop",
            "1",
            "-t",
            f"{duration_sec:.2f}",
            "-i",
            str(cover_path),
            "-i",
            str(video_path),
            "-filter_complex",
            filter_complex,
            "-map",
            "[v]",
            *v_encoder,
            "-an",
            "-movflags",
            "+faststart",
            str(out_path),
        ]

    return subprocess.run(cmd, capture_output=True, text=True, timeout=300)


def prepare_video_with_cover(
    video_path: Path,
    cover_path: Path,
    *,
    duration_sec: float = 0.16,
) -> Path:
    """Buat salinan MP4 sementara dengan gambar cover pada frame pertama (0 ms)."""
    ensure_dirs()
    tmp_dir = DATA_DIR / "tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    out_path = tmp_dir / f"cover_{video_path.stem[:40]}_{uuid.uuid4().hex[:6]}.mp4"

    ffmpeg_bin = _find_bin("ffmpeg")
    meta = _probe_video(video_path)

    # Coba NVENC GPU dulu (cepat di laptop NVIDIA), lalu fallback otomatis ke libx264 (VPS CPU)
    res = _run_ffmpeg_cover_prepend(
        ffmpeg_bin,
        video_path=video_path,
        cover_path=cover_path,
        out_path=out_path,
        meta=meta,
        duration_sec=duration_sec,
        use_nvenc=True,
    )
    if res.returncode != 0 or not out_path.is_file() or out_path.stat().st_size == 0:
        out_path.unlink(missing_ok=True)
        res = _run_ffmpeg_cover_prepend(
            ffmpeg_bin,
            video_path=video_path,
            cover_path=cover_path,
            out_path=out_path,
            meta=meta,
            duration_sec=duration_sec,
            use_nvenc=False,
        )
        if res.returncode != 0 or not out_path.is_file():
            out_path.unlink(missing_ok=True)
            err = (res.stderr or "").strip()[:300]
            raise RuntimeError(f"Gagal menyisipkan gambar cover ke video: {err}")

    return out_path
