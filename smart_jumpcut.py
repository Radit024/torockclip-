#!/usr/bin/env python3
"""Speech-safe jump-cut builder (anti-chop cut-to-cut).

Menghindari pemotongan tengah kata/tengah kalimat dengan:
1. Validasi batas kata berdasarkan Whisper word timestamps (tidak pernah memotong di tengah kata).
2. Margin napas aman: lead-in minimal 0.22s sebelum kata pertama & tail minimal 0.45s sesudah kata terakhir.
3. Merge otomatis gap pendek (< 0.85s) agar jeda obrolan natural tetap utuh.
4. Micro audio crossfade (25ms) di setiap sambungan cut-to-cut agar nol bunyi klik/putus mendadak.
5. Menghasilkan file `remapped_words.json` dengan timestamp kata terbaru yang 100% sinkron.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any


def _load_words(transcript_path: Path | None) -> list[dict[str, Any]]:
    if not transcript_path or not transcript_path.is_file():
        return []
    data = json.loads(transcript_path.read_text(encoding="utf-8-sig"))
    if isinstance(data, dict) and isinstance(data.get("words"), list):
        return [
            {
                "w": str(x.get("w") or x.get("word") or "").strip(),
                "start": float(x["start"]),
                "end": float(x["end"]),
            }
            for x in data["words"]
            if str(x.get("w") or x.get("word") or "").strip()
        ]
    return []


def _snap_ranges_to_words(
    raw_ranges: list[tuple[float, float]],
    words: list[dict[str, Any]],
    lead_pad: float,
    tail_pad: float,
    min_gap: float,
    max_dur: float,
) -> list[tuple[float, float]]:
    snapped: list[tuple[float, float]] = []
    for st, en in raw_ranges:
        # Expand if any word straddles start or end boundary
        s_adj, e_adj = st, en
        for w in words:
            if w["start"] < s_adj < w["end"]:
                s_adj = min(s_adj, w["start"] - lead_pad)
            if w["start"] < e_adj < w["end"]:
                e_adj = max(e_adj, w["end"] + tail_pad)
        # Ensure lead/tail padding around first & last word inside range
        inside = [w for w in words if w["end"] > s_adj and w["start"] < e_adj]
        if inside:
            s_adj = min(s_adj, inside[0]["start"] - lead_pad)
            e_adj = max(e_adj, inside[-1]["end"] + tail_pad)
        s_adj = max(0.0, s_adj)
        e_adj = min(max_dur, e_adj)
        if e_adj > s_adj + 0.15:
            snapped.append((round(s_adj, 3), round(e_adj, 3)))

    # Sort and merge overlapping or short-gap segments
    snapped.sort(key=lambda x: x[0])
    merged: list[tuple[float, float]] = []
    for st, en in snapped:
        if not merged:
            merged.append((st, en))
        else:
            prev_st, prev_en = merged[-1]
            if st - prev_en < min_gap:
                merged[-1] = (prev_st, max(prev_en, en))
            else:
                merged.append((st, en))
    return merged


def _probe_duration(src: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(src),
        ],
        text=True,
    )
    return float(out.strip())


def main() -> None:
    ap = argparse.ArgumentParser(description="Anti-chop speech-safe jump-cut builder")
    ap.add_argument("source", help="Video sumber uncut (MP4)")
    ap.add_argument("--out", required=True, help="Output MP4 hasil jump-cut aman")
    ap.add_argument(
        "--ranges",
        required=True,
        help="Daftar rentang keep dalam detik, mis. '74.65-77.25,89.75-109.50,119.35-137.65'",
    )
    ap.add_argument("--transcript", help="Path transcript.json untuk snap batas kata")
    ap.add_argument("--remap-out", help="Path output JSON word timestamps hasil remap")
    ap.add_argument("--lead-pad", type=float, default=0.22, help="Padding sebelum kata pertama (default: 0.22s)")
    ap.add_argument("--tail-pad", type=float, default=0.45, help="Padding sesudah kata terakhir (default: 0.45s)")
    ap.add_argument("--min-gap", type=float, default=0.85, help="Merge jeda kurang dari ini (default: 0.85s)")
    ap.add_argument("--crossfade", type=float, default=0.025, help="Durasi audio micro-crossfade (default: 0.025s)")
    ap.add_argument("--fps", type=int, default=30, help="FPS output (default: 30)")
    args = ap.parse_args()

    src = Path(args.source).resolve()
    out_mp4 = Path(args.out).resolve()
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    max_dur = _probe_duration(src)

    raw_ranges: list[tuple[float, float]] = []
    for part in args.ranges.split(","):
        part = part.strip()
        if not part:
            continue
        a, b = part.split("-")
        raw_ranges.append((float(a), float(b)))

    words = _load_words(Path(args.transcript) if args.transcript else None)
    ranges = _snap_ranges_to_words(
        raw_ranges,
        words,
        lead_pad=args.lead_pad,
        tail_pad=args.tail_pad,
        min_gap=args.min_gap,
        max_dur=max_dur,
    )
    if not ranges:
        raise SystemExit("[error] Tidak ada rentang valid untuk dipotong.")

    xf = max(0.0, min(0.06, args.crossfade))
    n = len(ranges)

    # Build FFmpeg filter_complex with exact video concat + smooth audio acrossfade
    v_filters = []
    a_filters = []
    for i, (st, en) in enumerate(ranges):
        # Slightly shorten video tail by xf on segments before a join so video stays 100% locked to acrossfade audio
        v_en = en - (xf if i < n - 1 else 0.0)
        v_filters.append(f"[0:v]trim=start={st:.3f}:end={v_en:.3f},setpts=PTS-STARTPTS[v{i}]")
        a_filters.append(f"[0:a]atrim=start={st:.3f}:end={en:.3f},asetpts=PTS-STARTPTS[a{i}]")

    v_concat = "".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[vout]"

    if n == 1:
        a_chain = "[a0]anull[aout]"
    else:
        chain_parts = []
        prev = "a0"
        for i in range(1, n):
            nxt = f"a{i}"
            out_lbl = "aout" if i == n - 1 else f"amix{i}"
            if xf > 0:
                chain_parts.append(
                    f"[{prev}][{nxt}]acrossfade=d={xf:.3f}:c1=tri:c2=tri[{out_lbl}]"
                )
            else:
                chain_parts.append(f"[{prev}][{nxt}]concat=n=2:v=0:a=1[{out_lbl}]")
            prev = out_lbl
        a_chain = ";".join(chain_parts)

    fc = ";".join(v_filters + a_filters + [v_concat, a_chain])
    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "error",
        "-i",
        str(src),
        "-filter_complex",
        fc,
        "-map",
        "[vout]",
        "-map",
        "[aout]",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "17",
        "-r",
        str(args.fps),
        "-g",
        "15",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True)

    # Remap word timestamps accurately accounting for acrossfade overlap
    remapped_words: list[dict[str, Any]] = []
    seg_meta: list[dict[str, Any]] = []
    cursor = 0.0
    for i, (st, en) in enumerate(ranges):
        eff_dur = (en - st) - (xf if i < n - 1 else 0.0)
        seg_meta.append(
            {
                "index": i,
                "src_start": st,
                "src_end": en,
                "out_start": round(cursor, 3),
                "out_end": round(cursor + eff_dur, 3),
            }
        )
        for w in words:
            if w["end"] > st and w["start"] < en:
                ns = max(0.0, w["start"] - st) + cursor
                ne = min(en - st, w["end"] - st) + cursor
                remapped_words.append(
                    {
                        "w": w["w"],
                        "start": round(ns, 3),
                        "end": round(ne, 3),
                    }
                )
        cursor += eff_dur

    out_dur = _probe_duration(out_mp4)
    print(f"[smart_jumpcut] Selesai -> {out_mp4} (dur={out_dur:.2f}s, {n} segmen, crossfade={int(xf*1000)}ms)")
    for s in seg_meta:
        print(
            f"  seg {s['index']}: src {s['src_start']:.2f}-{s['src_end']:.2f}s -> out {s['out_start']:.2f}-{s['out_end']:.2f}s"
        )

    if args.remap_out:
        rp = Path(args.remap_out).resolve()
        rp.parent.mkdir(parents=True, exist_ok=True)
        rp.write_text(
            json.dumps(
                {
                    "video": str(out_mp4),
                    "duration": round(out_dur, 3),
                    "segments": seg_meta,
                    "words": remapped_words,
                },
                indent=2,
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )
        print(f"[smart_jumpcut] Remapped words -> {rp} ({len(remapped_words)} kata)")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as exc:
        sys.exit(exc.returncode)
