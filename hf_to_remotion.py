#!/usr/bin/env python3
"""Bridge HyperFrames -> Remotion Studio:
Render komposisi HTML/GSAP HyperFrames menjadi transparent WebM overlay
dan langsung stage ke remotion-studio/public/assets/overlays/<name>.webm
agar bisa langsung dipakai lewat effect `hyperframes_overlay` di clips.json.
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

STUDIO_DIR = Path(__file__).resolve().parent / "remotion-studio"
OVERLAYS_DIR = STUDIO_DIR / "public" / "assets" / "overlays"


def _find_hyperframes_bin() -> str:
    for name in ("hyperframes.cmd", "hyperframes"):
        found = shutil.which(name)
        if found:
            return found
    raise SystemExit(
        "[error] CLI `hyperframes` tidak ditemukan. Install dengan `npm install -g hyperframes`."
    )


def main() -> None:
    ap = argparse.ArgumentParser(
        description="Render proyek HyperFrames ke transparent WebM overlay untuk Remotion Studio"
    )
    ap.add_argument("project_dir", help="Folder proyek HyperFrames (berisi index.html)")
    ap.add_argument(
        "--name",
        help="Nama file output tanpa ekstensi (default: nama folder proyek)",
    )
    ap.add_argument(
        "--quality",
        default="looks",
        choices=["draft", "looks", "delivery"],
        help="Kualitas render HyperFrames (default: looks)",
    )
    ap.add_argument(
        "--at",
        type=float,
        default=0.0,
        help="Timestamp contoh (detik) untuk potongan JSON clips.json yang dicetak",
    )
    ap.add_argument(
        "--duration",
        type=float,
        default=3.0,
        help="Durasi contoh (detik) untuk potongan JSON clips.json yang dicetak",
    )
    args = ap.parse_args()

    proj = Path(args.project_dir).resolve()
    if not (proj / "index.html").is_file():
        raise SystemExit(f"[error] index.html tidak ditemukan di {proj}")

    hf_bin = _find_hyperframes_bin()
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    slug = (args.name or proj.name).strip().replace(" ", "_")
    out_webm = OVERLAYS_DIR / f"{slug}.webm"

    print(f"[hf->remotion] Rendering transparent WebM dari {proj.name} -> {out_webm} ...", flush=True)
    subprocess.run(
        [
            hf_bin,
            "render",
            "--format",
            "webm",
            "--quality",
            args.quality,
            "-o",
            str(out_webm),
        ],
        cwd=str(proj),
        check=True,
    )

    rel_asset = f"assets/overlays/{slug}.webm"
    snippet = {
        "type": "hyperframes_overlay",
        "at": args.at,
        "duration": args.duration,
        "asset": rel_asset,
        "xPercent": 50,
        "yPercent": 50,
        "width": 1080,
        "opacity": 1.0,
        "muted": True,
    }
    print(f"\n[hf->remotion] Selesai -> {out_webm}")
    print("[hf->remotion] Tempel blok berikut ke `effects` di clips.json:\n")
    print(json.dumps(snippet, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as exc:
        sys.exit(exc.returncode)
