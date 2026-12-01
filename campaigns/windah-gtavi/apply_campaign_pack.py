#!/usr/bin/env python3
"""Post-processor otomatis khusus campaign Motion Klip: Windah GTA VI.

Fungsi:
  1. Menempelkan Watermark resmi Motion Klip di posisi aman (center X, skala 74%,
     zona tengah-bawah aman ~67% Y agar tidak terpotong UI kanan/bawah TikTok
     sesuai panduan video resmi ThbIdhbt0M0).
  2. Menyambungkan video template outro resmi (GTAVI_OutroVideo.mov, utuh 4.0 dtk
     tanpa efek/filter/watermark) tepat di akhir klip dalam format 1080x1920 30fps.
  3. Menghasilkan 2 frame QA (segmen utama + segmen outro) untuk verifikasi visual.

Contoh:
  D:\\Autoclip\\.venv\\Scripts\\python.exe D:\\Autoclip\\campaigns\\windah-gtavi\\apply_campaign_pack.py ^
      D:\\Autoclip\\projects\\windah-gtavi-13\\clips\\clip-01.mp4 ^
      --out D:\\Autoclip\\projects\\windah-gtavi-13\\clips-final\\clip-01_motionklip.mp4
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from pathlib import Path

CAMPAIGN_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = CAMPAIGN_DIR / "campaign.json"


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


def _probe_duration(ffprobe: str, path: Path) -> float:
    out = subprocess.check_output(
        [
            ffprobe,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    )
    try:
        return float(out.strip())
    except ValueError:
        return 0.0


def _build_channel_watermark_filter(
    input_idx: int,
    *,
    opacity: float = 0.38,
    size_px: int = 116,
    interval: float = 13.0,
    seed: str = "",
) -> str:
    """Anti-reupload channel mascot watermark applied ONLY to main segment (Y 195..1210, clear of Motion Klip bottom bar)."""
    waypoints = [(56, 195), (690, 345), (56, 1150), (255, 325), (875, 195), (645, 1210)]
    n = len(waypoints)
    iv = max(4.0, float(interval))
    fade_d = min(0.65, iv * 0.18)
    fps = 30
    loop_frames = max(1, int(round(iv * fps)))
    offset = sum(ord(ch) for ch in seed) % n if seed else 0
    slot_expr = f"mod(floor(t/{iv:.2f})+{offset},{n})"

    def _nested_if(vals: list[int]) -> str:
        expr = str(vals[-1])
        for i in range(n - 2, -1, -1):
            expr = f"if(eq({slot_expr},{i}),{vals[i]},{expr})"
        return expr

    x_expr = _nested_if([p[0] for p in waypoints])
    y_expr = f"({_nested_if([p[1] for p in waypoints])})+4*sin(t*1.15)"
    op = max(0.05, min(0.9, float(opacity)))
    return (
        f"[{input_idx}:v]scale=-1:{int(size_px)},format=rgba,colorchannelmixer=aa={op:.2f},"
        f"loop=loop={loop_frames - 1}:size=1:start=0,setpts=N/({fps}*TB),"
        f"fade=t=in:st=0:d={fade_d:.2f}:alpha=1,"
        f"fade=t=out:st={iv - fade_d:.2f}:d={fade_d:.2f}:alpha=1,"
        f"loop=loop=-1:size={loop_frames}:start=0,setpts=N/({fps}*TB)[ch_wm];"
        f"[main_wm][ch_wm]overlay=x='{x_expr}':y='{y_expr}':shortest=1:format=auto[main_final]"
    )


def apply_campaign_pack(
    input_video: Path,
    output_video: Path,
    *,
    watermark_scale: float = 0.74,
    bottom_margin: int = 140,
    add_channel_watermark: bool = False,
    save_qa_frames: bool = True,
) -> Path:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    watermark_png = Path(manifest["assets"]["watermark_png"])
    outro_video = Path(manifest["assets"]["outro_video"])
    ch_wm_png = Path(
        manifest["assets"].get(
            "channel_watermark_png",
            r"D:\Autoclip\remotion-studio\public\assets\branding\watermark_color.png",
        )
    )
    ch_wm_cfg = manifest.get("channel_watermark", {})

    if not input_video.is_file():
        raise SystemExit(f"[error] Video input tidak ditemukan: {input_video}")
    if not watermark_png.is_file():
        raise SystemExit(f"[error] Watermark campaign tidak ditemukan: {watermark_png}")
    if not outro_video.is_file():
        raise SystemExit(f"[error] Outro campaign tidak ditemukan: {outro_video}")

    ffmpeg = shutil.which("ffmpeg") or "ffmpeg"
    ffprobe = shutil.which("ffprobe") or "ffprobe"
    use_nvenc = _has_nvenc(ffmpeg)

    output_video.parent.mkdir(parents=True, exist_ok=True)
    # Bounding box non-transparan aktual dari Watermark New Model MotionKlip.png (1080x1920):
    # x=0..1080, y=1413..1601 (tinggi bar = 188px). Crop dulu agar penempatan Y presisi piksel.
    crop_w, crop_h, crop_y = 1080, 188, 1413
    wm_w = int(round(1080 * watermark_scale))
    wm_h = int(round(crop_h * (wm_w / crop_w)))
    wm_x = (1080 - wm_w) // 2
    wm_y = max(0, 1920 - wm_h - int(bottom_margin))

    use_ch_wm = bool(add_channel_watermark) and ch_wm_png.is_file()
    extra_inputs = ["-i", str(ch_wm_png)] if use_ch_wm else []
    ch_wm_filter = (
        ";"
        + _build_channel_watermark_filter(
            3,
            opacity=float(ch_wm_cfg.get("opacity", 0.38)),
            size_px=int(ch_wm_cfg.get("size_px", 116)),
            interval=float(ch_wm_cfg.get("interval_seconds", 13.0)),
            seed=input_video.stem,
        )
        if use_ch_wm
        else ""
    )
    main_v_pad = "[main_final]" if use_ch_wm else "[main_wm]"

    filter_complex = (
        f"[0:v]scale=1080:1920:force_original_aspect_ratio=decrease,"
        f"pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black,fps=30,format=yuv420p,setsar=1[main_base];"
        f"[1:v]crop={crop_w}:{crop_h}:0:{crop_y},scale={wm_w}:{wm_h},format=rgba[wm];"
        f"[main_base][wm]overlay={wm_x}:{wm_y}:format=auto[main_wm]"
        f"{ch_wm_filter};"
        f"[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[main_a];"
        f"[2:v]scale=1080:1920:force_original_aspect_ratio=decrease,"
        f"pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black,fps=30,format=yuv420p,setsar=1[outro_v];"
        f"[2:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
        f"loudnorm=I=-14:TP=-1.5:LRA=11[outro_a];"
        f"{main_v_pad}[main_a][outro_v][outro_a]concat=n=2:v=1:a=1[vout][aout]"
    )

    vcodec = (
        ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "19", "-pix_fmt", "yuv420p"]
        if use_nvenc
        else ["-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p"]
    )

    cmd = [
        ffmpeg,
        "-y",
        "-v",
        "error",
        "-i",
        str(input_video),
        "-i",
        str(watermark_png),
        "-i",
        str(outro_video),
        *extra_inputs,
        "-filter_complex",
        filter_complex,
        "-map",
        "[vout]",
        "-map",
        "[aout]",
        *vcodec,
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        str(output_video),
    ]
    subprocess.run(cmd, check=True)

    if save_qa_frames:
        total_dur = _probe_duration(ffprobe, output_video)
        main_sample = max(1.0, min(5.0, max(0.0, total_dur - 5.0)))
        outro_sample = max(0.5, total_dur - 2.0)
        qa_main = output_video.with_name(f"{output_video.stem}_qa_main.jpg")
        qa_outro = output_video.with_name(f"{output_video.stem}_qa_outro.jpg")
        subprocess.run(
            [ffmpeg, "-y", "-v", "error", "-ss", f"{main_sample:.2f}", "-i", str(output_video), "-frames:v", "1", str(qa_main)],
            check=True,
        )
        subprocess.run(
            [ffmpeg, "-y", "-v", "error", "-ss", f"{outro_sample:.2f}", "-i", str(output_video), "-frames:v", "1", str(qa_outro)],
            check=True,
        )
        print(f"[qa] Main frame : {qa_main}")
        print(f"[qa] Outro frame: {qa_outro}")

    print(f"[ok] Final campaign clip: {output_video}")
    return output_video


def main() -> None:
    parser = argparse.ArgumentParser(description="Terapkan Watermark + Outro resmi campaign Windah GTA VI.")
    parser.add_argument("input", type=Path, help="Path video klip 9:16 hasil render")
    parser.add_argument("--out", type=Path, required=True, help="Path video output final siap upload")
    parser.add_argument("--wm-scale", type=float, default=0.74, help="Skala lebar watermark (default 0.74)")
    parser.add_argument("--bottom-margin", type=int, default=140, help="Jarak dari tepi bawah layar dalam piksel (default 140, Y ~85%-92%)")
    parser.add_argument(
        "--add-channel-watermark",
        action="store_true",
        help="Tempelkan juga watermark pribadi anti-reupload (watermark_color.png) di segmen utama jika input belum memilikinya",
    )
    parser.add_argument("--no-qa", action="store_true", help="Lewati pembuatan frame QA")
    args = parser.parse_args()
    apply_campaign_pack(
        args.input.resolve(),
        args.out.resolve(),
        watermark_scale=args.wm_scale,
        bottom_margin=args.bottom_margin,
        add_channel_watermark=args.add_channel_watermark,
        save_qa_frames=not args.no_qa,
    )


if __name__ == "__main__":
    main()
