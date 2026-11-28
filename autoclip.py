#!/usr/bin/env python3
"""Antigravity Autoclip Pipeline (Opsi 1).

Local GPU-accelerated YouTube/Live autoclipping toolkit controlled by Antigravity:
  1. download       Download YouTube video or capture YouTube Live via yt-dlp
  2. transcribe     CUDA faster-whisper word-level transcription + loudness peaks
  3. inspect-frame  Extract a reference frame (with resolution info) for layout/facecam check
  4. cut            Render 9:16 (or 16:9) clips with NVENC GPU + word-synced captions & hook

Usage:
  D:\\Autoclip\\.venv\\Scripts\\python.exe D:\\Autoclip\\autoclip.py download <URL> --out projects/demo
  D:\\Autoclip\\.venv\\Scripts\\python.exe D:\\Autoclip\\autoclip.py transcribe projects/demo/source.mp4 --out projects/demo/work
  D:\\Autoclip\\.venv\\Scripts\\python.exe D:\\Autoclip\\autoclip.py cut projects/demo/clips.json --transcript projects/demo/work/transcript.json --out projects/demo/clips
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any


def _register_cuda_dlls() -> None:
    """Register pip-installed NVIDIA cuBLAS / NVRTC DLL dirs on Windows so CTranslate2 uses CUDA."""
    if sys.platform != "win32":
        return
    venv_site = Path(sys.prefix) / "Lib" / "site-packages" / "nvidia"
    if not venv_site.exists():
        return
    added: list[str] = []
    for sub in ("cublas/bin", "cuda_nvrtc/bin", "cudnn/bin"):
        d = venv_site / sub
        if d.is_dir():
            s = str(d)
            if hasattr(os, "add_dll_directory"):
                os.add_dll_directory(s)
            added.append(s)
    if added:
        os.environ["PATH"] = ";".join(added) + ";" + os.environ.get("PATH", "")


def _ensure_bin(name: str) -> str:
    found = shutil.which(name)
    if not found:
        # Refresh PATH from Windows registry if winget added it recently
        if sys.platform == "win32":
            import winreg

            parts = []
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
        raise SystemExit(f"[error] '{name}' not found on PATH.")
    return found


def _probe_video(path: Path) -> dict[str, Any]:
    ffprobe = _ensure_bin("ffprobe")
    cmd = [
        ffprobe,
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", check=True)
    data = json.loads(res.stdout)
    vstream = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), {})
    astream = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
    return {
        "width": int(vstream.get("width", 1920)),
        "height": int(vstream.get("height", 1080)),
        "duration": float(data.get("format", {}).get("duration", 0.0)),
        "has_audio": astream is not None,
    }


def _slugify(text: str, max_len: int = 40) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    return (slug[:max_len].rstrip("-")) or "clip"


def _stamp(seconds: float) -> str:
    m, s = divmod(max(0.0, seconds), 60.0)
    h, m = divmod(int(m), 60)
    return f"{h}:{m:02d}:{s:04.1f}" if h else f"{m:02d}:{s:04.1f}"


def _ass_time(seconds: float) -> str:
    cs = max(0, int(round(seconds * 100)))
    h, rem = divmod(cs, 360000)
    m, rem = divmod(rem, 6000)
    s, c = divmod(rem, 100)
    return f"{h}:{m:02d}:{s:02d}.{c:02d}"


def _hex_to_ass_bgr(hex_color: str) -> str:
    h = hex_color.strip().lstrip("#")
    if len(h) != 6:
        return "&H003BD4FF"
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H00{b}{g}{r}".upper()


def _escape_ass_text(text: str) -> str:
    return text.replace("\\", r"\\").replace("{", r"\{").replace("}", r"\}").replace("\n", r"\N")


def _escape_ffmpeg_filter_path(path: Path) -> str:
    # FFmpeg subtitles/ass filter on Windows expects forward slashes and escaped ':'
    s = str(path.resolve()).replace("\\", "/")
    s = s.replace(":", r"\:")
    s = s.replace("'", r"\'")
    return s


# ---------------------------------------------------------------------------
# 1. DOWNLOAD
# ---------------------------------------------------------------------------


def cmd_download(args: argparse.Namespace) -> None:
    ytdlp = _ensure_bin("yt-dlp")
    _ensure_bin("ffmpeg")
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    out_video = out_dir / "source.mp4"

    node_bin = shutil.which("node")
    js_args = ["--js-runtimes", f"node:{node_bin}"] if node_bin else []

    # Fetch metadata first
    info_cmd = [ytdlp, "--no-playlist", *js_args, "--dump-single-json", "--skip-download", args.url]
    info_res = subprocess.run(info_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    meta: dict[str, Any] = {}
    if info_res.returncode == 0 and info_res.stdout.strip():
        try:
            raw = json.loads(info_res.stdout)
            meta = {
                "id": raw.get("id"),
                "title": raw.get("title"),
                "uploader": raw.get("uploader") or raw.get("channel"),
                "uploader_id": raw.get("uploader_id") or "",
                "duration": raw.get("duration"),
                "is_live": bool(raw.get("is_live")),
                "was_live": bool(raw.get("was_live")),
                "upload_date": raw.get("upload_date"),
                "url": args.url,
            }
        except json.JSONDecodeError:
            pass

    fmt = "bv*[vcodec^=avc1][height<=1080]+ba[ext=m4a]/b[ext=mp4][height<=1080]/bv*[height<=1080]+ba/b"
    dl_cmd = [
        ytdlp,
        "--no-playlist",
        *js_args,
        "-f",
        fmt,
        "--merge-output-format",
        "mp4",
        "-o",
        str(out_video),
    ]
    if args.live_from_start:
        dl_cmd.append("--live-from-start")
    if args.live_duration:
        dl_cmd += [
            "--downloader",
            "ffmpeg",
            "--downloader-args",
            f"ffmpeg_i:-t {int(args.live_duration)}",
        ]
    if args.start or args.end:
        start_s = args.start or "0"
        end_s = args.end or "inf"
        dl_cmd += ["--download-sections", f"*{start_s}-{end_s}"]
    dl_cmd.append(args.url)

    print(f"[download] Mengunduh ke {out_video} ...", flush=True)
    if out_video.exists() and args.overwrite:
        out_video.unlink()
    subprocess.run(dl_cmd, check=True)

    probe = _probe_video(out_video)
    meta.update({"file": str(out_video), **probe})
    meta_path = out_dir / "source.json"
    meta_path.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print(
        f"[download] Selesai: {out_video} ({probe['width']}x{probe['height']}, "
        f"{_stamp(probe['duration'])}) -> {meta_path}",
        flush=True,
    )


# ---------------------------------------------------------------------------
# 2. TRANSCRIBE (CUDA faster-whisper + audio peaks)
# ---------------------------------------------------------------------------


def _pcm16k(src: Path) -> Any:
    import numpy as np

    ffmpeg = _ensure_bin("ffmpeg")
    fd, tmp = tempfile.mkstemp(suffix=".f32")
    os.close(fd)
    try:
        cmd = [ffmpeg, "-v", "error", "-y", "-i", str(src), "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", tmp]
        subprocess.run(cmd, check=True)
        if not os.path.getsize(tmp):
            raise SystemExit(f"[error] Audio track kosong pada {src}")
        return np.fromfile(tmp, dtype=np.float32)
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


def _loudness_levels(src: Path) -> list[tuple[float, float]]:
    ffmpeg = _ensure_bin("ffmpeg")
    cmd = [
        ffmpeg,
        "-v",
        "error",
        "-i",
        str(src),
        "-vn",
        "-af",
        "aresample=8000,asetnsamples=n=8000,astats=metadata=1:reset=1,"
        "ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-",
        "-f",
        "null",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        return []
    out: list[tuple[float, float]] = []
    t: float | None = None
    for line in res.stdout.splitlines():
        m = re.search(r"pts_time:([\d.]+)", line)
        if m:
            t = float(m.group(1))
            continue
        m = re.search(r"RMS_level=(-?[\d.]+|-inf)", line)
        if m and t is not None and m.group(1) != "-inf":
            out.append((t, float(m.group(1))))
    return out


def _find_peaks(
    levels: list[tuple[float, float]],
    sentences: list[dict[str, Any]],
    top: int = 15,
    apart: float = 20.0,
    over: float = 5.0,
) -> list[dict[str, Any]]:
    if len(levels) < 10:
        return []
    med = sorted(v for _, v in levels)[len(levels) // 2]
    picked: list[dict[str, Any]] = []
    for t, v in sorted(levels, key=lambda x: -x[1]):
        if v - med < over or len(picked) >= top:
            break
        if all(abs(t - p["t"]) >= apart for p in picked):
            line = next((s["text"] for s in sentences if s["start"] - 1.5 <= t <= s["end"] + 1.5), "")
            picked.append({"t": round(t, 1), "db_over": round(v - med, 1), "line": line})
    return sorted(picked, key=lambda p: p["t"])


def _merge_word_fragments(words: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for w in words:
        if out and w["w"][:1] in ("-", "'", "’") and len(w["w"]) > 1:
            out[-1] = {"w": out[-1]["w"] + w["w"], "start": out[-1]["start"], "end": w["end"]}
        else:
            out.append(w)
    return out


def _group_sentences(words: list[dict[str, Any]], max_gap: float = 0.85, max_len: int = 40) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    cur: list[dict[str, Any]] = []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1] if i + 1 < len(words) else None
        end_punct = w["w"][-1:] in ".?!"
        pause = nxt is not None and (nxt["start"] - w["end"] > max_gap)
        if nxt is None or end_punct or pause or len(cur) >= max_len:
            out.append(
                {
                    "start": cur[0]["start"],
                    "end": cur[-1]["end"],
                    "text": " ".join(x["w"] for x in cur),
                }
            )
            cur = []
    return out


def cmd_transcribe(args: argparse.Namespace) -> None:
    _register_cuda_dlls()
    _ensure_bin("ffmpeg")
    src = Path(args.video).resolve()
    if not src.is_file():
        raise SystemExit(f"[error] Video tidak ditemukan: {src}")
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    import torch
    from faster_whisper import WhisperModel

    device = args.device
    if device == "auto":
        device = "cuda" if torch.cuda.is_available() else "cpu"
    compute_type = "float16" if device == "cuda" else "int8"

    print(f"[transcribe] Extracting audio 16kHz dari {src.name} ...", flush=True)
    audio = _pcm16k(src)

    print(
        f"[transcribe] Memuat faster-whisper '{args.model}' di {device.upper()} ({compute_type}) ...",
        flush=True,
    )
    try:
        model = WhisperModel(args.model, device=device, compute_type=compute_type)
    except Exception as exc:
        if device == "cuda":
            print(f"[warn] CUDA gagal ({exc}), fallback ke CPU int8 ...", flush=True)
            device, compute_type = "cpu", "int8"
            model = WhisperModel(args.model, device=device, compute_type=compute_type)
        else:
            raise

    lang = None if args.language == "auto" else args.language
    segments, info = model.transcribe(audio, language=lang, word_timestamps=True, vad_filter=True)

    words: list[dict[str, Any]] = []
    total = info.duration or 1.0
    last_log = 0.0
    for seg in segments:
        for w in seg.words or []:
            tok = w.word.strip()
            if tok:
                words.append({"w": tok, "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
        if seg.end - last_log >= 60.0:
            print(f"  progress: {min(100, int(seg.end / total * 100))}% ({_stamp(seg.end)})", flush=True)
            last_log = seg.end

    words = _merge_word_fragments(words)
    sents = _group_sentences(words)

    print("[transcribe] Menganalisis puncak audio (peaks) ...", flush=True)
    peaks = _find_peaks(_loudness_levels(src), sents)
    probe = _probe_video(src)

    data = {
        "source": f"faster-whisper ({args.model}, {device}, {info.language})",
        "language": info.language,
        "video": str(src).replace("\\", "/"),
        "duration": probe["duration"],
        "words": words,
        "sentences": sents,
        "peaks": peaks,
    }
    (out_dir / "transcript.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

    with open(out_dir / "transcript.txt", "w", encoding="utf-8") as fh:
        for s in sents:
            fh.write(f"[{_stamp(s['start'])}-{_stamp(s['end'])}] {s['text']}\n")

    with open(out_dir / "peaks.txt", "w", encoding="utf-8") as fh:
        fh.write("Momen audio paling ramai/keras (dB di atas median), beserta kalimat yang diucapkan:\n")
        for p in peaks:
            fh.write(f"[{_stamp(p['t'])}] +{p['db_over']:g} dB  {p['line']}\n")
        if not peaks:
            fh.write("Tidak ada lonjakan suara ekstrem.\n")

    print(
        f"[transcribe] Selesai: {len(words)} kata, {len(sents)} baris ({info.language}, {device.upper()}), "
        f"{len(peaks)} audio peaks -> {out_dir}",
        flush=True,
    )


# ---------------------------------------------------------------------------
# 3. INSPECT FRAME
# ---------------------------------------------------------------------------


def cmd_inspect_frame(args: argparse.Namespace) -> None:
    ffmpeg = _ensure_bin("ffmpeg")
    src = Path(args.video).resolve()
    out = Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    probe = _probe_video(src)
    subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-ss", str(args.at), "-i", str(src), "-frames:v", "1", "-q:v", "2", str(out)],
        check=True,
    )
    print(f"[inspect-frame] Saved {out} ({probe['width']}x{probe['height']}, duration={_stamp(probe['duration'])})")


# ---------------------------------------------------------------------------
# 4. CUT (NVENC GPU + OpenCV face focus + ASS word-synced captions + hook)
# ---------------------------------------------------------------------------


def _detect_face_focus_x(video_path: Path, start: float, end: float, src_w: int, src_h: int) -> float:
    """Sample frames in [start, end] with OpenCV Haar face detector to find horizontal center (0..1)."""
    try:
        import cv2
    except ImportError:
        return 0.5

    cascade_path = os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_default.xml")
    if not os.path.exists(cascade_path):
        return 0.5
    detector = cv2.CascadeClassifier(cascade_path)
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return 0.5

    centers: list[float] = []
    dur = max(1.0, end - start)
    samples = min(12, max(4, int(dur // 3)))
    for i in range(samples):
        t = start + dur * (i + 0.5) / samples
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000.0)
        ok, frame = cap.read()
        if not ok or frame is None:
            continue
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        faces = detector.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5, minSize=(48, 48))
        if len(faces) > 0:
            # Pick largest face
            x, y, w, h = max(faces, key=lambda f: f[2] * f[3])
            centers.append((x + w / 2.0) / float(src_w))
    cap.release()
    if not centers:
        return 0.5
    centers.sort()
    return centers[len(centers) // 2]


def _build_ass_subtitles(
    words: list[dict[str, Any]],
    start: float,
    end: float,
    hook: str | None,
    style: dict[str, Any],
    play_w: int,
    play_h: int,
) -> str:
    font = style.get("font", "Arial Black")
    font_size = int(style.get("font_size", 68 if play_h > play_w else 48))
    accent_bgr = _hex_to_ass_bgr(style.get("accent", "#FFD43B"))
    words_per_line = int(style.get("words_per_line", 3))
    uppercase = bool(style.get("uppercase", True))
    position = style.get("position", "bottom")

    # Safe vertical margins (clear of TikTok/Reels/Shorts bottom UI & top tabs)
    if play_h > play_w:
        margin_v = {"bottom": 420, "middle": 880, "top": 1350}.get(position, 420)
        hook_margin_v = 260
    else:
        margin_v = 70
        hook_margin_v = 60

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {play_w}
PlayResY: {play_h}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,{font},{font_size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,6,2,2,80,80,{margin_v},1
Style: Hook,{font},{int(font_size * 0.82)},&H00000000,&H00000000,{accent_bgr},{accent_bgr},-1,0,0,0,100,100,0,0,3,18,0,8,90,90,{hook_margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines: list[str] = []

    if hook and hook.strip():
        hook_dur = min(3.5, max(1.5, end - start))
        lines.append(
            f"Dialogue: 1,{_ass_time(0.0)},{_ass_time(hook_dur)},Hook,,0,0,0,,{_escape_ass_text(hook.strip())}"
        )

    clip_words = [w for w in words if w["end"] > start and w["start"] < end]
    # Group into small readable chunks (e.g. 3 words)
    chunks: list[list[dict[str, Any]]] = []
    cur: list[dict[str, Any]] = []
    for w in clip_words:
        cur.append(w)
        if len(cur) >= words_per_line or w["w"][-1:] in ".?!" or len(" ".join(x["w"] for x in cur)) > 20:
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)

    for chunk in chunks:
        # Emit one Dialogue event per active word in the chunk so the spoken word pops in accent color
        for idx, active in enumerate(chunk):
            ev_start = max(0.0, active["start"] - start)
            next_start = chunk[idx + 1]["start"] - start if idx + 1 < len(chunk) else (active["end"] - start)
            ev_end = min(end - start, max(ev_start + 0.08, next_start))
            parts = []
            for j, item in enumerate(chunk):
                txt = item["w"].upper() if uppercase else item["w"]
                txt = _escape_ass_text(txt)
                if j == idx:
                    parts.append(r"{\c" + accent_bgr + r"\fscx108\fscy108}" + txt + r"{\c&H00FFFFFF&\fscx100\fscy100}")
                else:
                    parts.append(txt)
            lines.append(
                f"Dialogue: 0,{_ass_time(ev_start)},{_ass_time(ev_end)},Cap,,0,0,0,,{' '.join(parts)}"
            )

    return header + "\n".join(lines) + "\n"


def _has_nvenc() -> bool:
    ffmpeg = _ensure_bin("ffmpeg")
    res = subprocess.run(
        [ffmpeg, "-hide_banner", "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=256x256:d=0.1", "-c:v", "h264_nvenc", "-f", "null", "-"],
        capture_output=True,
    )
    return res.returncode == 0


def cmd_cut(args: argparse.Namespace) -> None:
    ffmpeg = _ensure_bin("ffmpeg")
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
    probe = _probe_video(video_path)
    src_w, src_h = probe["width"], probe["height"]

    encoder = args.encoder
    if encoder == "auto":
        encoder = "nvenc" if _has_nvenc() else "cpu"
    print(f"[cut] Video sumber: {video_path.name} ({src_w}x{src_h}) | Encoder: {encoder.upper()}", flush=True)

    style = cfg.get("style", {})
    summary_lines = [f"# Hasil Autoclip — {video_path.name}\n"]

    for idx, clip in enumerate(cfg.get("clips", []), 1):
        cid = str(clip.get("id", f"{idx:02d}"))
        title = clip.get("title", f"Clip {cid}")
        hook = clip.get("hook", "")
        caption = clip.get("caption", "")
        start = float(clip["start"])
        end = float(clip["end"])
        dur = max(1.0, end - start)
        reframe = clip.get("reframe", "auto")

        out_file = out_dir / f"clip-{cid}_{_slugify(title)}.mp4"
        play_w, play_h = (1920, 1080) if reframe == "horizontal" else (1080, 1920)

        with tempfile.TemporaryDirectory() as tmp:
            ass_path = Path(tmp) / "captions.ass"
            has_subs = bool(words or hook) and clip.get("captions", True) is not False
            if has_subs:
                ass_content = _build_ass_subtitles(words, start, end, hook, style, play_w, play_h)
                ass_path.write_text(ass_content, encoding="utf-8")

            ass_filter = f",ass='{_escape_ffmpeg_filter_path(ass_path)}'" if has_subs else ""

            if reframe == "horizontal":
                vf = f"scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1{ass_filter}"
                filter_args = ["-vf", vf]
            elif reframe == "fit":
                fc = (
                    f"[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=25:5[bg];"
                    f"[0:v]scale=1080:-2:force_original_aspect_ratio=decrease[fg];"
                    f"[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1{ass_filter}[vout]"
                )
                filter_args = ["-filter_complex", fc, "-map", "[vout]", "-map", "0:a?"]
            elif reframe == "stack" and clip.get("facecam"):
                cam = clip["facecam"]
                game = clip.get("game")
                cam_crop = f"crop={cam['w']}:{cam['h']}:{cam['x']}:{cam['y']},scale=1080:760:force_original_aspect_ratio=increase,crop=1080:760"
                if game:
                    game_crop = f"crop={game['w']}:{game['h']}:{game['x']}:{game['y']},scale=1080:1160:force_original_aspect_ratio=increase,crop=1080:1160"
                else:
                    game_crop = "scale=1080:1160:force_original_aspect_ratio=increase,crop=1080:1160"
                fc = f"[0:v]{cam_crop}[top];[0:v]{game_crop}[bot];[top][bot]vstack=inputs=2,setsar=1{ass_filter}[vout]"
                filter_args = ["-filter_complex", fc, "-map", "[vout]", "-map", "0:a?"]
            else:
                # auto (face focus) or center crop to 9:16
                if "focus_x" in clip:
                    focus_x = float(clip["focus_x"])
                elif reframe == "auto":
                    focus_x = _detect_face_focus_x(video_path, start, end, src_w, src_h)
                else:
                    focus_x = 0.5
                crop_w = min(src_w, int(round(src_h * 9.0 / 16.0)))
                crop_w -= crop_w % 2
                crop_x = int(round(focus_x * src_w - crop_w / 2.0))
                crop_x = max(0, min(src_w - crop_w, crop_x))
                vf = f"crop={crop_w}:{src_h}:{crop_x}:0,scale=1080:1920,setsar=1{ass_filter}"
                filter_args = ["-vf", vf]

            if encoder == "nvenc":
                vcodec_args = ["-c:v", "h264_nvenc", "-preset", "p5", "-cq", "20", "-pix_fmt", "yuv420p"]
            else:
                vcodec_args = ["-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p"]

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
                str(video_path),
                *filter_args,
                *vcodec_args,
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-af",
                "loudnorm=I=-14:TP=-1.5:LRA=11",
                "-movflags",
                "+faststart",
                str(out_file),
            ]
            print(f"  [{cid}] Merender {out_file.name} ({_stamp(start)} -> {_stamp(end)}, {dur:.1f}s) ...", flush=True)
            subprocess.run(cmd, check=True)

        summary_lines.append(
            f"## Clip {cid} — {title}\n"
            f"- **File:** `{out_file}`\n"
            f"- **Rentang:** `{_stamp(start)} - {_stamp(end)}` ({dur:.1f} detik)\n"
            f"- **Mode framing:** `{reframe}`\n"
            f"- **Hook:** {hook or '-'}\n"
            f"- **Caption:** {caption or '-'}\n"
        )

    summary_path = out_dir / "summary.md"
    summary_path.write_text("\n".join(summary_lines), encoding="utf-8")
    print(f"[cut] Semua klip selesai -> {summary_path}", flush=True)


# ---------------------------------------------------------------------------
# 5. SCAN LIVE CHAT (Find hype spikes across multi-hour VODs)
# ---------------------------------------------------------------------------

HYPE_RE = re.compile(
    r"(wkwk|haha|ngakak|anjir|anjay|gokil|gila|clip|klip|omg|wtf|buset|parah|kaget|pecah|keren|mantap|gg|lmao|lol|woy|astaga|banger|hype|epic|sheesh|no way|brooo|jir)",
    re.IGNORECASE,
)


def cmd_scan_chat(args: argparse.Namespace) -> None:
    chat_path = Path(args.chat_json).resolve()
    if not chat_path.is_file():
        raise SystemExit(f"[error] File chat tidak ditemukan: {chat_path}")

    bin_sec = int(args.bin_seconds)
    bins: dict[int, dict[str, Any]] = {}
    total_msgs = 0

    with open(chat_path, "r", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                continue
            action = obj.get("replayChatItemAction") or {}
            offset_ms = action.get("videoOffsetTimeMsec")
            if offset_ms is None:
                continue
            try:
                sec = float(offset_ms) / 1000.0
            except (TypeError, ValueError):
                continue
            if sec < 0:
                continue

            for sub in action.get("actions") or []:
                item = (sub.get("addChatItemAction") or {}).get("item") or {}
                renderer = (
                    item.get("liveChatTextMessageRenderer")
                    or item.get("liveChatPaidMessageRenderer")
                    or {}
                )
                if not renderer:
                    continue
                runs = (renderer.get("message") or {}).get("runs") or []
                text = "".join(r.get("text", "") for r in runs).strip()
                author = ((renderer.get("authorName") or {}).get("simpleText")) or ""
                if not text:
                    continue
                total_msgs += 1
                b = int(sec // bin_sec)
                entry = bins.setdefault(b, {"count": 0, "authors": set(), "hype": 0, "samples": []})
                entry["count"] += 1
                if author:
                    entry["authors"].add(author)
                if HYPE_RE.search(text):
                    entry["hype"] += 1
                if len(entry["samples"]) < 8:
                    entry["samples"].append(text[:90])

    if not bins:
        raise SystemExit("[error] Tidak ada pesan chat yang terbaca.")

    # Score each bin: unique chatters + 1.5 * hype keyword hits
    scored: list[dict[str, Any]] = []
    for b, e in bins.items():
        uniq = len(e["authors"])
        score = uniq + 1.5 * e["hype"]
        scored.append(
            {
                "start": b * bin_sec,
                "end": (b + 1) * bin_sec,
                "messages": e["count"],
                "unique_chatters": uniq,
                "hype_hits": e["hype"],
                "score": round(score, 1),
                "samples": e["samples"],
            }
        )

    scored.sort(key=lambda x: -x["score"])
    picked: list[dict[str, Any]] = []
    min_gap = float(args.min_gap)
    for item in scored:
        if len(picked) >= args.top:
            break
        if all(abs(item["start"] - p["start"]) >= min_gap for p in picked):
            picked.append(item)

    picked.sort(key=lambda x: x["start"])
    out_path = Path(args.out).resolve() if args.out else chat_path.with_name("chat_hype.json")
    out_path.write_text(json.dumps({"total_messages": total_msgs, "top_moments": picked}, indent=2, ensure_ascii=False), encoding="utf-8")

    print(f"[scan-chat] Total {total_msgs:,} pesan dipindai -> Top {len(picked)} momen paling hype:")
    for i, m in enumerate(picked, 1):
        print(
            f"  #{i:02d} [{_stamp(m['start'])} - {_stamp(m['end'])}] "
            f"score={m['score']} (msgs={m['messages']}, uniq={m['unique_chatters']}, hype={m['hype_hits']})"
        )
        print(f"       contoh chat: {' | '.join(m['samples'][:5])}")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main() -> None:
    ap = argparse.ArgumentParser(description="Antigravity Autoclip Pipeline (yt-dlp + CUDA Whisper + NVENC FFmpeg)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_dl = sub.add_parser("download", help="Unduh video atau tangkap live stream YouTube")
    p_dl.add_argument("url", help="URL video atau live YouTube")
    p_dl.add_argument("--out", required=True, help="Folder output project (mis. projects/live-1)")
    p_dl.add_argument("--live-from-start", action="store_true", help="Ambil live YouTube dari awal siaran")
    p_dl.add_argument("--live-duration", type=int, help="Batas durasi tangkap live (detik), mis. 600")
    p_dl.add_argument("--start", help="Potong unduhan mulai waktu (mis. 00:10:00)")
    p_dl.add_argument("--end", help="Potong unduhan sampai waktu (mis. 00:30:00)")
    p_dl.add_argument("--overwrite", action="store_true", help="Timpa source.mp4 jika sudah ada")
    p_dl.set_defaults(func=cmd_download)

    p_tr = sub.add_parser("transcribe", help="Transkripsi audio dengan faster-whisper GPU + deteksi puncak suara")
    p_tr.add_argument("video", help="Path file video/audio")
    p_tr.add_argument("--out", required=True, help="Folder output work/")
    p_tr.add_argument("--model", default="large-v3-turbo", help="Model Whisper (default: large-v3-turbo)")
    p_tr.add_argument("--language", default="auto", help="Bahasa (auto, id, en, ...)")
    p_tr.add_argument("--device", choices=["auto", "cuda", "cpu"], default="auto")
    p_tr.set_defaults(func=cmd_transcribe)

    p_fr = sub.add_parser("inspect-frame", help="Ambil 1 frame untuk mengecek layout / koordinat facecam")
    p_fr.add_argument("video", help="Path file video")
    p_fr.add_argument("--at", type=float, default=15.0, help="Detik ke berapa frame diambil")
    p_fr.add_argument("--out", required=True, help="Path output .jpg")
    p_fr.set_defaults(func=cmd_inspect_frame)

    p_cut = sub.add_parser("cut", help="Potong dan render klip vertikal 9:16 + caption + hook")
    p_cut.add_argument("clips_json", help="Path file clips.json yang ditulis Antigravity")
    p_cut.add_argument("--transcript", help="Path work/transcript.json untuk caption per kata")
    p_cut.add_argument("--out", required=True, help="Folder output clips/")
    p_cut.add_argument("--encoder", choices=["auto", "nvenc", "cpu"], default="auto")
    p_cut.set_defaults(func=cmd_cut)

    p_sc = sub.add_parser("scan-chat", help="Pindai file live_chat.json untuk menemukan momen paling ramai")
    p_sc.add_argument("chat_json", help="Path file *.live_chat.json hasil yt-dlp")
    p_sc.add_argument("--top", type=int, default=8, help="Jumlah puncak momen yang dicari (default: 8)")
    p_sc.add_argument("--bin-seconds", type=int, default=20, help="Lebar jendela per detik (default: 20)")
    p_sc.add_argument("--min-gap", type=int, default=180, help="Jarak minimal antar momen dalam detik (default: 180)")
    p_sc.add_argument("--out", help="Path output JSON hasil scan")
    p_sc.set_defaults(func=cmd_scan_chat)

    args = ap.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
