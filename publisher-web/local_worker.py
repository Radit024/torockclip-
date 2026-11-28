#!/usr/bin/env python3
"""Local GPU Worker untuk Autoclip Desk.

Menghubungkan laptop lokal (GPU CUDA + NVENC) ke backend Autoclip Desk di VPS
secara outbound (tanpa perlu buka port router / IP publik).

Cara pakai:
  1. Mode Antrean Otomatis (ambil link YouTube dari website VPS, proses di laptop, upload klip balik):
     D:\\Autoclip\\.venv\\Scripts\\python.exe D:\\Autoclip\\publisher-web\\local_worker.py --server https://domain-vps.com --token TOKEN_ANDA

  2. Mode Sync Folder (langsung unggah klip yang sudah selesai di-render ke website VPS):
     D:\\Autoclip\\.venv\\Scripts\\python.exe D:\\Autoclip\\publisher-web\\local_worker.py --server https://domain-vps.com --token TOKEN_ANDA --sync-dir D:\\Autoclip\\projects\\cIP7foUraNc\\clips-remotion
"""

from __future__ import annotations

import argparse
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

WORKSPACE_ROOT = Path(__file__).resolve().parent.parent
AUTOCLIP_PY = WORKSPACE_ROOT / "autoclip.py"
REMOTION_RENDER_PY = WORKSPACE_ROOT / "remotion_render.py"
PROJECTS_DIR = WORKSPACE_ROOT / "projects"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from backend.antislop_copy import build_antislop_caption, clean_caption  # noqa: E402
from backend.library import _detect_project_channel, _find_matching_cover, _parse_captions_md  # noqa: E402
from backend.multipart import encode_multipart  # noqa: E402


def _detect_gpu() -> str:
    try:
        out = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
            stderr=subprocess.DEVNULL,
            text=True,
            timeout=5,
        ).strip()
        if out:
            return out.splitlines()[0].strip()
    except Exception:
        pass
    return "CPU / GPU lokal"


def _api_request(
    server: str,
    token: str,
    method: str,
    path: str,
    *,
    json_body: dict[str, Any] | None = None,
    fields: list[tuple[str, str]] | None = None,
    files: list[tuple[str, Path]] | None = None,
    timeout: int = 60,
) -> dict[str, Any]:
    url = server.rstrip("/") + path
    headers: dict[str, str] = {"Accept": "application/json"}
    if token:
        headers["X-Worker-Token"] = token
    data: bytes | None = None
    if fields is not None or files is not None:
        data, content_type = encode_multipart(fields or [], files or [])
        headers["Content-Type"] = content_type
    elif json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", "replace")
    return json.loads(raw) if raw.strip() else {}


def _run_step(cmd: list[str]) -> None:
    print(f"[worker] menjalankan: {' '.join(cmd)}", flush=True)
    proc = subprocess.run(cmd, cwd=str(WORKSPACE_ROOT))
    if proc.returncode != 0:
        raise RuntimeError(f"Perintah gagal dengan kode keluar {proc.returncode}: {' '.join(cmd[:4])}")


def _build_clips_plan(
    *,
    work_dir: Path,
    target_clips: int,
    aspect_ratio: str,
    default_title: str,
    channel: str = "",
    channel_handle: str = "",
) -> dict[str, Any]:
    """Bangun clips.json otomatis dari transcript.json (segmen padat + batas kalimat)."""
    transcript_path = work_dir / "transcript.json"
    if not transcript_path.is_file():
        raise RuntimeError("File work/transcript.json tidak ditemukan setelah transkripsi.")
    data = json.loads(transcript_path.read_text(encoding="utf-8"))
    segments = data.get("segments") or []
    if not segments:
        raise RuntimeError("Transkrip kosong sehingga tidak ada segmen yang dapat dipotong.")

    # Kelompokkan segmen menjadi jendela 35-55 detik dengan kepadatan kata tertinggi
    windows: list[dict[str, Any]] = []
    n = len(segments)
    for i in range(n):
        start = float(segments[i].get("start", 0))
        texts: list[str] = []
        end = start
        j = i
        while j < n and (end - start) < 42.0:
            seg = segments[j]
            end = float(seg.get("end", end))
            t = str(seg.get("text") or "").strip()
            if t:
                texts.append(t)
            j += 1
        dur = end - start
        if dur < 18.0:
            continue
        joined = " ".join(texts).strip()
        word_count = len(joined.split())
        # Skor berdasarkan kepadatan kata + kata seru / tanda tanya / tanda seru
        excitement = len(re.findall(r"[!?]|wkwk|anjir|gila|parah|banget|serius|wah", joined.lower()))
        score = (word_count / max(dur, 1.0)) * 10.0 + excitement * 2.5
        windows.append(
            {
                "start": round(start, 2),
                "end": round(min(end, start + 58.0), 2),
                "score": score,
                "text": joined,
            }
        )

    windows.sort(key=lambda w: -w["score"])
    picked: list[dict[str, Any]] = []
    for w in windows:
        if len(picked) >= target_clips:
            break
        if all(abs(w["start"] - p["start"]) >= 45.0 for p in picked):
            picked.append(w)

    if not picked:
        # Fallback: ambil 1 klip awal
        first_start = float(segments[0].get("start", 0))
        first_end = min(first_start + 45.0, float(segments[-1].get("end", first_start + 30.0)))
        picked = [{"start": round(first_start, 2), "end": round(first_end, 2), "text": default_title}]

    picked.sort(key=lambda w: w["start"])
    clips_entries: list[dict[str, Any]] = []
    for idx, item in enumerate(picked, 1):
        snippet = re.sub(r"\s+", " ", item["text"]).strip()
        short_title = " ".join(snippet.split()[:8]) or f"{default_title} Part {idx}"
        hook_text = " ".join(snippet.split()[:5]).upper() or f"MOMEN #{idx}"
        clips_entries.append(
            {
                "id": f"{idx:02d}",
                "title": clean_caption(short_title)[:80],
                "hook": hook_text[:45],
                "start": item["start"],
                "end": item["end"],
                "reframe": "center" if aspect_ratio == "9:16" else "full",
                "caption": build_antislop_caption(
                    snippet=snippet,
                    title=short_title,
                    channel=channel,
                    channel_handle=channel_handle,
                ),
            }
        )

    return {
        "video": "source.mp4",
        "style": {
            "font": "Arial Black",
            "font_size": 64,
            "accent": "#FFD43B",
            "position": "bottom",
            "words_per_line": 3,
            "uppercase": True,
        },
        "clips": clips_entries,
    }


def _extract_cover(video_path: Path) -> Path | None:
    cover_path = video_path.with_suffix(".cover.png")
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-ss",
                "00:00:01.5",
                "-i",
                str(video_path),
                "-frames:v",
                "1",
                str(cover_path),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=30,
            check=False,
        )
        return cover_path if cover_path.is_file() else None
    except Exception:
        return None


def _process_job(server: str, token: str, worker_name: str, job: dict[str, Any]) -> None:
    job_id = job["id"]
    job_dir = PROJECTS_DIR / job_id
    work_dir = job_dir / "work"
    clips_dir = job_dir / "clips"
    job_dir.mkdir(parents=True, exist_ok=True)

    def report(state: str, pct: int, msg: str, err: str = "") -> None:
        _api_request(
            server,
            token,
            "PATCH",
            f"/api/worker/jobs/{job_id}",
            json_body={
                "state": state,
                "progress_pct": pct,
                "status_message": msg,
                "error_message": err,
            },
        )

    try:
        # 1. Download via autoclip.py
        report("downloading", 15, "Mengunduh video YouTube di laptop lokal...")
        dl_cmd = [
            sys.executable,
            str(AUTOCLIP_PY),
            "download",
            job["youtube_url"],
            "--out",
            str(job_dir),
            "--overwrite",
        ]
        if job.get("start_time"):
            dl_cmd += ["--start", str(job["start_time"])]
        if job.get("end_time"):
            dl_cmd += ["--end", str(job["end_time"])]
        if job.get("source_mode") == "live":
            dl_cmd.append("--live-from-start")
            if int(job.get("live_duration") or 0) > 0:
                dl_cmd += ["--live-duration", str(int(job["live_duration"]))]
        _run_step(dl_cmd)

        source_mp4 = job_dir / "source.mp4"
        if not source_mp4.is_file():
            candidates = list(job_dir.glob("*.mp4"))
            if not candidates:
                raise RuntimeError("File video hasil unduhan tidak ditemukan.")
            source_mp4 = candidates[0]

        # 2. Transcribe with local GPU CUDA faster-whisper
        report("transcribing", 45, "Menjalankan transkripsi audio GPU (faster-whisper)...")
        _run_step(
            [
                sys.executable,
                str(AUTOCLIP_PY),
                "transcribe",
                str(source_mp4),
                "--out",
                str(work_dir),
            ]
        )

        # 3. Build clips.json & Cut with NVENC GPU
        report("rendering", 70, "Memilih momen terbaik dan merender klip dengan GPU...")
        channel_name = _detect_project_channel(job_dir, str(job.get("title") or job_id)[:40])
        channel_handle = ""
        src_json = job_dir / "source.json"
        if src_json.is_file():
            try:
                channel_handle = str(json.loads(src_json.read_text(encoding="utf-8")).get("uploader_id") or "").strip()
            except Exception:
                channel_handle = ""
        plan = _build_clips_plan(
            work_dir=work_dir,
            target_clips=int(job.get("target_clips") or 4),
            aspect_ratio=str(job.get("aspect_ratio") or "9:16"),
            default_title=str(job.get("title") or "Klip YouTube"),
            channel=channel_name,
            channel_handle=channel_handle,
        )
        plan["video"] = source_mp4.name
        clips_json_path = job_dir / "clips.json"
        clips_json_path.write_text(
            json.dumps(plan, indent=2, ensure_ascii=False), encoding="utf-8"
        )

        clip_style = str(job.get("clip_style") or "clean")
        use_remotion = clip_style == "meme" and REMOTION_RENDER_PY.is_file()
        if use_remotion:
            for item in plan["clips"]:
                item["effects"] = [
                    {"type": "zoom_punch", "at": 2.0, "duration": 0.45, "intensity": 1.08}
                ]
            clips_json_path.write_text(
                json.dumps(plan, indent=2, ensure_ascii=False), encoding="utf-8"
            )
            _run_step(
                [
                    sys.executable,
                    str(REMOTION_RENDER_PY),
                    str(clips_json_path),
                    "--transcript",
                    str(work_dir / "transcript.json"),
                    "--out",
                    str(clips_dir),
                ]
            )
        else:
            _run_step(
                [
                    sys.executable,
                    str(AUTOCLIP_PY),
                    "cut",
                    str(clips_json_path),
                    "--transcript",
                    str(work_dir / "transcript.json"),
                    "--out",
                    str(clips_dir),
                ]
            )

        # 4. Upload rendered clips back to VPS
        rendered = sorted(clips_dir.glob("*.mp4"))
        if not rendered:
            raise RuntimeError("Tidak ada file klip .mp4 yang dihasilkan oleh autoclip cut.")

        meta_by_index = {f"{i:02d}": c for i, c in enumerate(plan["clips"], 1)}
        total = len(rendered)
        for idx, mp4 in enumerate(rendered, 1):
            pct = 75 + int((idx / total) * 20)
            report("uploading", pct, f"Mengunggah klip {idx} dari {total} ke server website...")
            clip_meta = meta_by_index.get(f"{idx:02d}", {})
            cover = _find_matching_cover(mp4) or _extract_cover(mp4)
            files: list[tuple[str, Path]] = [("video", mp4)]
            if cover:
                files.append(("cover", cover))
            fields = [
                ("title", str(clip_meta.get("title") or mp4.stem)),
                ("caption", str(clip_meta.get("caption") or "")),
                ("channel", channel_name),
                ("project_label", str(job.get("title") or job_id)[:40]),
            ]
            _api_request(
                server,
                token,
                "POST",
                f"/api/worker/jobs/{job_id}/upload-clip",
                fields=fields,
                files=files,
                timeout=600,
            )

        report(
            "completed",
            100,
            f"Selesai. {total} klip berhasil dikirim ke halaman Upload Klip.",
        )
        print(f"[worker:{worker_name}] job {job_id} selesai ({total} klip).", flush=True)
    except Exception as exc:
        err_msg = str(exc)[:400]
        print(f"[worker:{worker_name}] job {job_id} gagal: {err_msg}", flush=True)
        try:
            report("failed", 0, "Proses di laptop gagal.", err_msg)
        except Exception:
            pass


def sync_directory(server: str, token: str, folder: Path) -> None:
    """Unggah semua klip .mp4 di folder lokal (beserta cover & captions.md) ke server VPS."""
    if not folder.is_dir():
        raise SystemExit(f"Folder tidak ditemukan: {folder}")
    captions_map = _parse_captions_md(folder / "captions.md")
    videos = sorted(p for p in folder.glob("*.mp4") if not p.name.lower().startswith("source"))
    if not videos:
        raise SystemExit(f"Tidak ada file klip .mp4 di {folder}")

    project_root = folder.parent if folder.name.startswith("clips") else folder
    channel_name = _detect_project_channel(project_root, project_root.name)
    print(f"[sync] Mengunggah {len(videos)} klip ({channel_name}) dari {folder} ke {server}...")
    for idx, mp4 in enumerate(videos, 1):
        meta = captions_map.get(mp4.name, {})
        cover = _find_matching_cover(mp4)
        files: list[tuple[str, Path]] = [("video", mp4)]
        if cover:
            files.append(("cover", cover))
        fields = [
            ("title", clean_caption(meta.get("title") or mp4.stem)),
            ("caption", clean_caption(meta.get("caption") or "")),
            ("channel", channel_name),
            ("project_label", project_root.name),
        ]
        _api_request(
            server,
            token,
            "POST",
            "/api/worker/sync-clip",
            fields=fields,
            files=files,
            timeout=600,
        )
        print(f"  [{idx}/{len(videos)}] terkirim: {mp4.name}")
    print("[sync] Semua klip berhasil disinkronkan ke server website.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Autoclip Desk Local GPU Worker")
    parser.add_argument(
        "--server",
        default=os.environ.get("AUTOCLIP_SERVER_URL", "http://127.0.0.1:8787"),
        help="URL server Autoclip Desk (lokal atau VPS HTTPS)",
    )
    parser.add_argument(
        "--token",
        default=os.environ.get("WORKER_TOKEN", ""),
        help="WORKER_TOKEN yang cocok dengan konfigurasi di server VPS",
    )
    parser.add_argument(
        "--name",
        default=os.environ.get("WORKER_NAME", socket.gethostname()),
        help="Nama pengenal worker laptop ini",
    )
    parser.add_argument(
        "--interval",
        type=int,
        default=10,
        help="Interval cek antrean baru dalam detik (default: 10)",
    )
    parser.add_argument(
        "--sync-dir",
        help="Mode sekali jalan: langsung unggah semua klip .mp4 di folder ini ke server",
    )
    args = parser.parse_args()

    if args.sync_dir:
        sync_directory(args.server, args.token, Path(args.sync_dir).resolve())
        return

    gpu = _detect_gpu()
    hostname = socket.gethostname()
    print(f"[worker] Terhubung ke {args.server} sebagai '{args.name}' ({gpu})", flush=True)

    current_job_id = ""
    while True:
        try:
            _api_request(
                args.server,
                args.token,
                "POST",
                "/api/worker/heartbeat",
                json_body={
                    "worker_name": args.name,
                    "hostname": hostname,
                    "gpu_info": gpu,
                    "current_job_id": current_job_id,
                },
                timeout=15,
            )
            claimed = _api_request(
                args.server,
                args.token,
                "POST",
                "/api/worker/claim",
                json_body={"worker_name": args.name},
                timeout=15,
            )
            job = claimed.get("job")
            if job:
                current_job_id = str(job["id"])
                _process_job(args.server, args.token, args.name, job)
                current_job_id = ""
                continue
        except urllib.error.HTTPError as e:
            print(f"[worker] HTTP {e.code}: {e.reason}", flush=True)
        except Exception as e:
            print(f"[worker] Menunggu koneksi ke server ({e})", flush=True)

        time.sleep(max(3, args.interval))


if __name__ == "__main__":
    main()
