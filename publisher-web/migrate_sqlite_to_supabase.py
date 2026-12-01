"""Migrasi satu perintah dari SQLite lokal (data/publisher.db) ke Supabase Postgres.

Cara pakai:
    python migrate_sqlite_to_supabase.py
    python migrate_sqlite_to_supabase.py --database-url "postgresql://..."
"""

from __future__ import annotations

import argparse
import os
import sqlite3
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Salin seluruh data Autoclip Desk dari SQLite lokal ke Supabase Postgres."
    )
    parser.add_argument(
        "--sqlite",
        default=str(BASE_DIR / "data" / "publisher.db"),
        help="Path file SQLite sumber (default: data/publisher.db)",
    )
    parser.add_argument(
        "--database-url",
        default="",
        help="Connection string Supabase Postgres (default: membaca DATABASE_URL dari .env/environment)",
    )
    args = parser.parse_args()

    if args.database_url.strip():
        os.environ["DATABASE_URL"] = args.database_url.strip()

    from backend import config, db  # noqa: E402

    if not config.IS_POSTGRES:
        print(
            "[GAGAL] DATABASE_URL belum diset ke URL Postgres (postgresql://...).\n"
            "Isi DATABASE_URL di publisher-web/.env atau kirim lewat --database-url."
        )
        return 1

    sqlite_path = Path(args.sqlite).resolve()
    if not sqlite_path.is_file():
        print(f"[GAGAL] File SQLite tidak ditemukan: {sqlite_path}")
        return 1

    print(f"[1/3] Menyiapkan skema tabel + RLS di Supabase Postgres...")
    db.init_db()

    print(f"[2/3] Membaca data lokal dari {sqlite_path}...")
    src = sqlite3.connect(str(sqlite_path))
    src.row_factory = sqlite3.Row

    existing_tables = {
        r["name"]
        for r in src.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        ).fetchall()
    }

    table_plan: list[tuple[str, list[str], str]] = [
        (
            "accounts",
            [
                "id", "name", "provider", "api_key", "external_id",
                "connected_platforms", "social_accounts_json", "is_default",
                "last_checked_at", "status", "status_message",
                "created_at", "updated_at",
            ],
            "ON CONFLICT (id) DO NOTHING",
        ),
        (
            "publish_jobs",
            [
                "id", "account_id", "account_name", "provider", "source_type",
                "video_path", "video_name", "cover_path", "title", "caption",
                "tiktok_caption", "instagram_caption", "platforms_json",
                "options_json", "scheduled_for", "request_id", "media_id",
                "overall_state", "error_message", "created_at", "updated_at",
            ],
            "ON CONFLICT (id) DO NOTHING",
        ),
        (
            "job_outcomes",
            [
                "job_id", "platform", "state", "post_id",
                "post_url", "error", "updated_at",
            ],
            "ON CONFLICT (job_id, platform) DO NOTHING",
        ),
        (
            "app_settings",
            ["key", "value"],
            "ON CONFLICT (key) DO UPDATE SET value = CASE WHEN excluded.value != '' THEN excluded.value ELSE app_settings.value END",
        ),
        (
            "clip_jobs",
            [
                "id", "youtube_url", "video_id", "title", "thumbnail_url",
                "source_mode", "start_time", "end_time", "live_duration",
                "target_clips", "aspect_ratio", "clip_style", "notes", "state",
                "progress_pct", "status_message", "result_clips_json",
                "worker_name", "error_message", "created_at", "updated_at",
            ],
            "ON CONFLICT (id) DO NOTHING",
        ),
        (
            "worker_heartbeats",
            ["worker_name", "hostname", "gpu_info", "current_job_id", "last_seen_at"],
            "ON CONFLICT (worker_name) DO NOTHING",
        ),
        (
            "clip_markers",
            ["clip_key", "manual_uploaded", "channel_override", "updated_at"],
            "ON CONFLICT (clip_key) DO NOTHING",
        ),
        (
            "monitored_channels",
            [
                "id", "channel_id", "name", "handle", "channel_url", "is_live",
                "live_video_id", "live_title", "live_url", "live_thumbnail",
                "last_notified_video_id", "recent_videos_json",
                "last_checked_at", "last_error", "created_at", "updated_at",
            ],
            "ON CONFLICT (channel_id) DO NOTHING",
        ),
        (
            "motion_campaigns",
            [
                "id", "title", "source_channel", "status", "payout_rate",
                "min_views", "max_payout", "budget_info", "platforms_json",
                "requirements", "deadline", "source_url", "campaign_url",
                "raw_brief", "linked_channel_id", "external_message_id",
                "created_at", "updated_at",
            ],
            "ON CONFLICT (id) DO NOTHING",
        ),
    ]

    print("[3/3] Menyinkronkan data ke Supabase Postgres...")
    with db.get_conn() as pg_conn:
        for table, cols, conflict_clause in table_plan:
            if table not in existing_tables:
                print(f"  - {table}: dilewati (tidak ada di SQLite)")
                continue
            sqlite_cols = {
                r["name"]
                for r in src.execute(f"PRAGMA table_info({table})").fetchall()
            }
            active_cols = [c for c in cols if c in sqlite_cols]
            rows = src.execute(
                f"SELECT {', '.join(active_cols)} FROM {table}"
            ).fetchall()
            placeholders = ", ".join(["?"] * len(active_cols))
            sql = (
                f"INSERT INTO {table} ({', '.join(active_cols)}) "
                f"VALUES ({placeholders}) {conflict_clause}"
            )
            migrated = 0
            for r in rows:
                cur = pg_conn.execute(sql, tuple(r[c] for c in active_cols))
                if getattr(cur, "rowcount", 0) > 0:
                    migrated += 1
            print(f"  - {table}: {len(rows)} baris lokal -> {migrated} baris masuk/diperbarui")

    src.close()
    print("\nSelesai! Database lokal dan VPS sekarang bisa berbagi Supabase Postgres yang sama.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
