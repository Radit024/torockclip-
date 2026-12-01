"""Lapisan database dual-engine (Supabase Postgres + fallback SQLite lokal)."""

from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

from .config import DATABASE_URL, DB_PATH, IS_POSTGRES, ensure_dirs

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:  # pragma: no cover - hanya dibutuhkan jika DATABASE_URL diset
    psycopg = None  # type: ignore[assignment]
    dict_row = None  # type: ignore[assignment]


def is_postgres() -> bool:
    return IS_POSTGRES


def db_engine_name() -> str:
    return "supabase_postgres" if IS_POSTGRES else "sqlite"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def mask_key(api_key: str) -> str:
    clean = (api_key or "").strip()
    if len(clean) <= 8:
        return "••••••••" if clean else ""
    return f"{clean[:4]}••••{clean[-4:]}"


def _qmark_to_pyformat(sql: str, has_params: bool) -> str:
    """Ubah placeholder '?' bergaya SQLite menjadi '%s' untuk psycopg tanpa merusak literal string."""
    if not has_params and "?" not in sql:
        return sql
    out: list[str] = []
    in_single = False
    i = 0
    n = len(sql)
    while i < n:
        ch = sql[i]
        if ch == "'":
            out.append(ch)
            if in_single and i + 1 < n and sql[i + 1] == "'":
                out.append("'")
                i += 2
                continue
            in_single = not in_single
        elif ch == "?" and not in_single:
            out.append("%s")
        elif ch == "%" and has_params:
            out.append("%%")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


class _PgConnWrapper:
    """Adapter ringan agar query SQLite-style tetap berjalan mulus di Supabase Postgres."""

    def __init__(self, conn: Any) -> None:
        self._conn = conn

    def execute(self, sql: str, params: Any = None) -> Any:
        has_params = params is not None
        pg_sql = _qmark_to_pyformat(sql, has_params=has_params)
        if has_params:
            return self._conn.execute(pg_sql, params)
        return self._conn.execute(pg_sql)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


@contextmanager
def get_conn() -> Iterator[Any]:
    if IS_POSTGRES:
        if psycopg is None or dict_row is None:
            raise RuntimeError(
                "Paket psycopg belum terpasang. Jalankan pip install 'psycopg[binary]>=3.2.0'."
            )
        raw_conn = psycopg.connect(
            DATABASE_URL,
            row_factory=dict_row,
            connect_timeout=10,
            prepare_threshold=None,
        )
        conn = _PgConnWrapper(raw_conn)
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
        return

    ensure_dirs()
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


_POSTGRES_DDL_STATEMENTS: tuple[str, ...] = (
    """
    CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider TEXT NOT NULL CHECK (provider IN ('woopsocial', 'uploadpost')),
        api_key TEXT NOT NULL,
        external_id TEXT NOT NULL DEFAULT '',
        connected_platforms TEXT NOT NULL DEFAULT '[]',
        social_accounts_json TEXT NOT NULL DEFAULT '[]',
        is_default INTEGER NOT NULL DEFAULT 0,
        last_checked_at TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'unchecked',
        status_message TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS publish_jobs (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        account_name TEXT NOT NULL,
        provider TEXT NOT NULL,
        source_type TEXT NOT NULL,
        video_path TEXT NOT NULL,
        video_name TEXT NOT NULL,
        cover_path TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL DEFAULT '',
        caption TEXT NOT NULL DEFAULT '',
        tiktok_caption TEXT NOT NULL DEFAULT '',
        instagram_caption TEXT NOT NULL DEFAULT '',
        platforms_json TEXT NOT NULL DEFAULT '[]',
        options_json TEXT NOT NULL DEFAULT '{}',
        scheduled_for TEXT NOT NULL DEFAULT '',
        request_id TEXT NOT NULL DEFAULT '',
        media_id TEXT NOT NULL DEFAULT '',
        overall_state TEXT NOT NULL DEFAULT 'queued',
        error_message TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS job_outcomes (
        id SERIAL PRIMARY KEY,
        job_id TEXT NOT NULL REFERENCES publish_jobs(id) ON DELETE CASCADE,
        platform TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'queued',
        post_id TEXT NOT NULL DEFAULT '',
        post_url TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        UNIQUE(job_id, platform)
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS clip_jobs (
        id TEXT PRIMARY KEY,
        youtube_url TEXT NOT NULL,
        video_id TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL DEFAULT '',
        thumbnail_url TEXT NOT NULL DEFAULT '',
        source_mode TEXT NOT NULL DEFAULT 'video',
        start_time TEXT NOT NULL DEFAULT '',
        end_time TEXT NOT NULL DEFAULT '',
        live_duration INTEGER NOT NULL DEFAULT 0,
        target_clips INTEGER NOT NULL DEFAULT 4,
        aspect_ratio TEXT NOT NULL DEFAULT '9:16',
        clip_style TEXT NOT NULL DEFAULT 'clean',
        notes TEXT NOT NULL DEFAULT '',
        state TEXT NOT NULL DEFAULT 'queued',
        progress_pct INTEGER NOT NULL DEFAULT 0,
        status_message TEXT NOT NULL DEFAULT 'Menunggu laptop aktif',
        result_clips_json TEXT NOT NULL DEFAULT '[]',
        worker_name TEXT NOT NULL DEFAULT '',
        error_message TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS worker_heartbeats (
        worker_name TEXT PRIMARY KEY,
        hostname TEXT NOT NULL DEFAULT '',
        gpu_info TEXT NOT NULL DEFAULT '',
        current_job_id TEXT NOT NULL DEFAULT '',
        last_seen_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS clip_markers (
        clip_key TEXT PRIMARY KEY,
        manual_uploaded INTEGER NOT NULL DEFAULT 0,
        channel_override TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS monitored_channels (
        id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        handle TEXT NOT NULL DEFAULT '',
        channel_url TEXT NOT NULL,
        is_live INTEGER NOT NULL DEFAULT 0,
        live_video_id TEXT NOT NULL DEFAULT '',
        live_title TEXT NOT NULL DEFAULT '',
        live_url TEXT NOT NULL DEFAULT '',
        live_thumbnail TEXT NOT NULL DEFAULT '',
        last_notified_video_id TEXT NOT NULL DEFAULT '',
        recent_videos_json TEXT NOT NULL DEFAULT '[]',
        last_checked_at TEXT NOT NULL DEFAULT '',
        last_error TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS motion_campaigns (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        source_channel TEXT NOT NULL DEFAULT 'Discord Motion Clip',
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'watching', 'joined', 'closed')),
        payout_rate TEXT NOT NULL DEFAULT '',
        min_views TEXT NOT NULL DEFAULT '',
        max_payout TEXT NOT NULL DEFAULT '',
        budget_info TEXT NOT NULL DEFAULT '',
        platforms_json TEXT NOT NULL DEFAULT '["tiktok","instagram"]',
        requirements TEXT NOT NULL DEFAULT '',
        deadline TEXT NOT NULL DEFAULT '',
        source_url TEXT NOT NULL DEFAULT '',
        campaign_url TEXT NOT NULL DEFAULT '',
        raw_brief TEXT NOT NULL DEFAULT '',
        linked_channel_id TEXT NOT NULL DEFAULT '',
        external_message_id TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """,
    "ALTER TABLE clip_jobs ADD COLUMN IF NOT EXISTS clip_style TEXT NOT NULL DEFAULT 'clean'",
    "CREATE INDEX IF NOT EXISTS idx_publish_jobs_created_at ON publish_jobs (created_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_job_outcomes_job_id ON job_outcomes (job_id)",
    "CREATE INDEX IF NOT EXISTS idx_clip_jobs_state_created ON clip_jobs (state, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_motion_campaigns_ext_msg ON motion_campaigns (external_message_id)",
)

_RLS_TABLES: tuple[str, ...] = (
    "accounts",
    "publish_jobs",
    "job_outcomes",
    "app_settings",
    "clip_jobs",
    "worker_heartbeats",
    "clip_markers",
    "monitored_channels",
    "motion_campaigns",
)


def init_db() -> None:
    with get_conn() as conn:
        if IS_POSTGRES:
            for stmt in _POSTGRES_DDL_STATEMENTS:
                conn.execute(stmt)
            # Kunci semua tabel dari PostgREST anon/authenticated karena menyimpan API key & token
            for tbl in _RLS_TABLES:
                conn.execute(f"ALTER TABLE public.{tbl} ENABLE ROW LEVEL SECURITY")
        else:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS accounts (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    provider TEXT NOT NULL CHECK (provider IN ('woopsocial', 'uploadpost')),
                    api_key TEXT NOT NULL,
                    external_id TEXT NOT NULL DEFAULT '',
                    connected_platforms TEXT NOT NULL DEFAULT '[]',
                    social_accounts_json TEXT NOT NULL DEFAULT '[]',
                    is_default INTEGER NOT NULL DEFAULT 0,
                    last_checked_at TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'unchecked',
                    status_message TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS publish_jobs (
                    id TEXT PRIMARY KEY,
                    account_id TEXT NOT NULL,
                    account_name TEXT NOT NULL,
                    provider TEXT NOT NULL,
                    source_type TEXT NOT NULL,
                    video_path TEXT NOT NULL,
                    video_name TEXT NOT NULL,
                    cover_path TEXT NOT NULL DEFAULT '',
                    title TEXT NOT NULL DEFAULT '',
                    caption TEXT NOT NULL DEFAULT '',
                    tiktok_caption TEXT NOT NULL DEFAULT '',
                    instagram_caption TEXT NOT NULL DEFAULT '',
                    platforms_json TEXT NOT NULL DEFAULT '[]',
                    options_json TEXT NOT NULL DEFAULT '{}',
                    scheduled_for TEXT NOT NULL DEFAULT '',
                    request_id TEXT NOT NULL DEFAULT '',
                    media_id TEXT NOT NULL DEFAULT '',
                    overall_state TEXT NOT NULL DEFAULT 'queued',
                    error_message TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS job_outcomes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_id TEXT NOT NULL REFERENCES publish_jobs(id) ON DELETE CASCADE,
                    platform TEXT NOT NULL,
                    state TEXT NOT NULL DEFAULT 'queued',
                    post_id TEXT NOT NULL DEFAULT '',
                    post_url TEXT NOT NULL DEFAULT '',
                    error TEXT NOT NULL DEFAULT '',
                    updated_at TEXT NOT NULL,
                    UNIQUE(job_id, platform)
                );

                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS clip_jobs (
                    id TEXT PRIMARY KEY,
                    youtube_url TEXT NOT NULL,
                    video_id TEXT NOT NULL DEFAULT '',
                    title TEXT NOT NULL DEFAULT '',
                    thumbnail_url TEXT NOT NULL DEFAULT '',
                    source_mode TEXT NOT NULL DEFAULT 'video',
                    start_time TEXT NOT NULL DEFAULT '',
                    end_time TEXT NOT NULL DEFAULT '',
                    live_duration INTEGER NOT NULL DEFAULT 0,
                    target_clips INTEGER NOT NULL DEFAULT 4,
                    aspect_ratio TEXT NOT NULL DEFAULT '9:16',
                    clip_style TEXT NOT NULL DEFAULT 'clean',
                    notes TEXT NOT NULL DEFAULT '',
                    state TEXT NOT NULL DEFAULT 'queued',
                    progress_pct INTEGER NOT NULL DEFAULT 0,
                    status_message TEXT NOT NULL DEFAULT 'Menunggu laptop aktif',
                    result_clips_json TEXT NOT NULL DEFAULT '[]',
                    worker_name TEXT NOT NULL DEFAULT '',
                    error_message TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS worker_heartbeats (
                    worker_name TEXT PRIMARY KEY,
                    hostname TEXT NOT NULL DEFAULT '',
                    gpu_info TEXT NOT NULL DEFAULT '',
                    current_job_id TEXT NOT NULL DEFAULT '',
                    last_seen_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS clip_markers (
                    clip_key TEXT PRIMARY KEY,
                    manual_uploaded INTEGER NOT NULL DEFAULT 0,
                    channel_override TEXT NOT NULL DEFAULT '',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS monitored_channels (
                    id TEXT PRIMARY KEY,
                    channel_id TEXT NOT NULL UNIQUE,
                    name TEXT NOT NULL,
                    handle TEXT NOT NULL DEFAULT '',
                    channel_url TEXT NOT NULL,
                    is_live INTEGER NOT NULL DEFAULT 0,
                    live_video_id TEXT NOT NULL DEFAULT '',
                    live_title TEXT NOT NULL DEFAULT '',
                    live_url TEXT NOT NULL DEFAULT '',
                    live_thumbnail TEXT NOT NULL DEFAULT '',
                    last_notified_video_id TEXT NOT NULL DEFAULT '',
                    recent_videos_json TEXT NOT NULL DEFAULT '[]',
                    last_checked_at TEXT NOT NULL DEFAULT '',
                    last_error TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS motion_campaigns (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    source_channel TEXT NOT NULL DEFAULT 'Discord Motion Clip',
                    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'watching', 'joined', 'closed')),
                    payout_rate TEXT NOT NULL DEFAULT '',
                    min_views TEXT NOT NULL DEFAULT '',
                    max_payout TEXT NOT NULL DEFAULT '',
                    budget_info TEXT NOT NULL DEFAULT '',
                    platforms_json TEXT NOT NULL DEFAULT '["tiktok","instagram"]',
                    requirements TEXT NOT NULL DEFAULT '',
                    deadline TEXT NOT NULL DEFAULT '',
                    source_url TEXT NOT NULL DEFAULT '',
                    campaign_url TEXT NOT NULL DEFAULT '',
                    raw_brief TEXT NOT NULL DEFAULT '',
                    linked_channel_id TEXT NOT NULL DEFAULT '',
                    external_message_id TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                """
            )
            # Migrasi ringan untuk DB SQLite lama yang belum punya kolom clip_style
            cols = {
                r["name"]
                for r in conn.execute("PRAGMA table_info(clip_jobs)").fetchall()
            }
            if "clip_style" not in cols:
                conn.execute(
                    "ALTER TABLE clip_jobs ADD COLUMN clip_style TEXT NOT NULL DEFAULT 'clean'"
                )

        defaults = {
            "default_provider": "woopsocial",
            "default_hashtags": "#klip #reels #tiktokindonesia",
            "default_tiktok_privacy": "PUBLIC_TO_EVERYONE",
            "default_instagram_share_to_feed": "true",
            "default_timezone": "Asia/Jakarta",
            "monitor_interval_minutes": "5",
            "live_webhook_url": "",
            "discord_campaign_channel_id": "",
            "discord_bot_token": "",
            "remote_vps_url": "",
            "remote_vps_token": "",
        }
        for key, value in defaults.items():
            conn.execute(
                "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING",
                (key, value),
            )


def _serialize_account(row: Any, *, include_secret: bool = False) -> dict[str, Any]:
    data = {
        "id": row["id"],
        "name": row["name"],
        "provider": row["provider"],
        "api_key_masked": mask_key(row["api_key"]),
        "has_api_key": bool(row["api_key"]),
        "external_id": row["external_id"],
        "connected_platforms": json.loads(row["connected_platforms"] or "[]"),
        "social_accounts": json.loads(row["social_accounts_json"] or "[]"),
        "is_default": bool(row["is_default"]),
        "last_checked_at": row["last_checked_at"],
        "status": row["status"],
        "status_message": row["status_message"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }
    if include_secret:
        data["api_key"] = row["api_key"]
    return data


def list_accounts(*, include_secret: bool = False) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM accounts ORDER BY is_default DESC, created_at DESC"
        ).fetchall()
    return [_serialize_account(r, include_secret=include_secret) for r in rows]


def get_account(account_id: str, *, include_secret: bool = False) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM accounts WHERE id = ?", (account_id,)
        ).fetchone()
    if not row:
        return None
    return _serialize_account(row, include_secret=include_secret)


def create_account(
    *,
    name: str,
    provider: str,
    api_key: str,
    external_id: str = "",
    connected_platforms: list[str] | None = None,
    social_accounts: list[dict[str, Any]] | None = None,
    is_default: bool = False,
    status: str = "connected",
    status_message: str = "",
) -> dict[str, Any]:
    now = utc_now_iso()
    account_id = f"acc_{uuid.uuid4().hex[:10]}"
    with get_conn() as conn:
        existing_count = conn.execute("SELECT COUNT(*) AS cnt FROM accounts").fetchone()["cnt"]
        make_default = 1 if (is_default or existing_count == 0) else 0
        if make_default:
            conn.execute("UPDATE accounts SET is_default = 0")
        conn.execute(
            """
            INSERT INTO accounts (
                id, name, provider, api_key, external_id,
                connected_platforms, social_accounts_json,
                is_default, last_checked_at, status, status_message,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                account_id,
                name.strip(),
                provider,
                api_key.strip(),
                external_id.strip(),
                json.dumps(connected_platforms or []),
                json.dumps(social_accounts or []),
                make_default,
                now,
                status,
                status_message,
                now,
                now,
            ),
        )
        row = conn.execute(
            "SELECT * FROM accounts WHERE id = ?", (account_id,)
        ).fetchone()
    return _serialize_account(row)


def update_account(account_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    now = utc_now_iso()
    allowed = {
        "name",
        "api_key",
        "external_id",
        "connected_platforms",
        "social_accounts_json",
        "is_default",
        "last_checked_at",
        "status",
        "status_message",
    }
    clean: dict[str, Any] = {}
    for k, v in updates.items():
        if k not in allowed:
            continue
        if k == "connected_platforms" and isinstance(v, list):
            clean[k] = json.dumps(v)
        elif k == "social_accounts_json" and isinstance(v, list):
            clean[k] = json.dumps(v)
        elif k == "is_default":
            clean[k] = 1 if v else 0
        else:
            clean[k] = v

    if not clean:
        return get_account(account_id)

    clean["updated_at"] = now
    with get_conn() as conn:
        if clean.get("is_default") == 1:
            conn.execute("UPDATE accounts SET is_default = 0")
        assignments = ", ".join(f"{k} = ?" for k in clean)
        params = list(clean.values()) + [account_id]
        conn.execute(f"UPDATE accounts SET {assignments} WHERE id = ?", params)
        row = conn.execute(
            "SELECT * FROM accounts WHERE id = ?", (account_id,)
        ).fetchone()
    return _serialize_account(row) if row else None


def delete_account(account_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM accounts WHERE id = ?", (account_id,))
        if cur.rowcount > 0:
            has_default = conn.execute(
                "SELECT COUNT(*) AS cnt FROM accounts WHERE is_default = 1"
            ).fetchone()["cnt"]
            if not has_default:
                first = conn.execute(
                    "SELECT id FROM accounts ORDER BY created_at ASC LIMIT 1"
                ).fetchone()
                if first:
                    conn.execute(
                        "UPDATE accounts SET is_default = 1 WHERE id = ?",
                        (first["id"],),
                    )
            return True
    return False


def _serialize_job(row: Any, outcomes: list[Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "account_id": row["account_id"],
        "account_name": row["account_name"],
        "provider": row["provider"],
        "source_type": row["source_type"],
        "video_path": row["video_path"],
        "video_name": row["video_name"],
        "cover_path": row["cover_path"],
        "title": row["title"],
        "caption": row["caption"],
        "tiktok_caption": row["tiktok_caption"],
        "instagram_caption": row["instagram_caption"],
        "platforms": json.loads(row["platforms_json"] or "[]"),
        "options": json.loads(row["options_json"] or "{}"),
        "scheduled_for": row["scheduled_for"],
        "request_id": row["request_id"],
        "media_id": row["media_id"],
        "overall_state": row["overall_state"],
        "error_message": row["error_message"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "outcomes": [
            {
                "platform": o["platform"],
                "state": o["state"],
                "post_id": o["post_id"],
                "post_url": o["post_url"],
                "error": o["error"],
                "updated_at": o["updated_at"],
            }
            for o in outcomes
        ],
    }


def compute_overall_state(outcomes: list[dict[str, Any]], scheduled_for: str = "") -> str:
    if not outcomes:
        return "scheduled" if scheduled_for else "queued"
    states = [str(o.get("state") or "queued") for o in outcomes]
    if all(s == "cancelled" for s in states):
        return "cancelled"
    if all(s == "published" for s in states):
        return "published"
    if all(s in ("failed", "skipped", "cancelled") for s in states):
        if any(s == "failed" for s in states):
            return "failed"
        return "cancelled" if any(s == "cancelled" for s in states) else "failed"
    if any(s in ("processing", "queued") for s in states):
        if scheduled_for and all(s == "queued" for s in states):
            return "scheduled"
        return "processing"
    if any(s == "published" for s in states) and any(s == "failed" for s in states):
        return "partial"
    return "processing"


def create_job(
    *,
    account_id: str,
    account_name: str,
    provider: str,
    source_type: str,
    video_path: str,
    video_name: str,
    cover_path: str,
    title: str,
    caption: str,
    tiktok_caption: str,
    instagram_caption: str,
    platforms: list[str],
    options: dict[str, Any],
    scheduled_for: str,
    request_id: str,
    media_id: str,
    outcomes: list[dict[str, Any]],
    error_message: str = "",
) -> dict[str, Any]:
    now = utc_now_iso()
    job_id = f"job_{uuid.uuid4().hex[:10]}"
    overall = (
        "failed"
        if error_message and not outcomes
        else compute_overall_state(outcomes, scheduled_for)
    )
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO publish_jobs (
                id, account_id, account_name, provider, source_type,
                video_path, video_name, cover_path, title, caption,
                tiktok_caption, instagram_caption, platforms_json,
                options_json, scheduled_for, request_id, media_id,
                overall_state, error_message, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                job_id,
                account_id,
                account_name,
                provider,
                source_type,
                video_path,
                video_name,
                cover_path,
                title,
                caption,
                tiktok_caption,
                instagram_caption,
                json.dumps(platforms),
                json.dumps(options),
                scheduled_for,
                request_id,
                media_id,
                overall,
                error_message,
                now,
                now,
            ),
        )
        for o in outcomes:
            conn.execute(
                """
                INSERT INTO job_outcomes (
                    job_id, platform, state, post_id, post_url, error, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (job_id, platform) DO UPDATE SET
                    state = excluded.state,
                    post_id = excluded.post_id,
                    post_url = excluded.post_url,
                    error = excluded.error,
                    updated_at = excluded.updated_at
                """,
                (
                    job_id,
                    o["platform"],
                    o.get("state", "queued"),
                    o.get("post_id", ""),
                    o.get("post_url", ""),
                    o.get("error", ""),
                    now,
                ),
            )
    return get_job(job_id)  # type: ignore[return-value]


def get_job(job_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM publish_jobs WHERE id = ?", (job_id,)
        ).fetchone()
        if not row:
            return None
        outcomes = conn.execute(
            "SELECT * FROM job_outcomes WHERE job_id = ? ORDER BY platform ASC",
            (job_id,),
        ).fetchall()
    return _serialize_job(row, outcomes)


def list_jobs(
    *, account_id: str = "", state: str = "", limit: int = 100
) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if account_id:
        clauses.append("account_id = ?")
        params.append(account_id)
    if state and state != "all":
        clauses.append("overall_state = ?")
        params.append(state)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(limit)
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT * FROM publish_jobs {where} ORDER BY created_at DESC LIMIT ?",
            params,
        ).fetchall()
        results: list[dict[str, Any]] = []
        for row in rows:
            outcomes = conn.execute(
                "SELECT * FROM job_outcomes WHERE job_id = ? ORDER BY platform ASC",
                (row["id"],),
            ).fetchall()
            results.append(_serialize_job(row, outcomes))
    return results


def update_job_outcomes(
    job_id: str,
    *,
    outcomes: list[dict[str, Any]],
    request_id: str | None = None,
    media_id: str | None = None,
    error_message: str = "",
) -> dict[str, Any] | None:
    existing = get_job(job_id)
    if not existing:
        return None
    now = utc_now_iso()
    overall = compute_overall_state(outcomes, existing["scheduled_for"])
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE publish_jobs
            SET overall_state = ?,
                request_id = COALESCE(NULLIF(?, ''), request_id),
                media_id = COALESCE(NULLIF(?, ''), media_id),
                error_message = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (overall, request_id or "", media_id or "", error_message, now, job_id),
        )
        for o in outcomes:
            conn.execute(
                """
                INSERT INTO job_outcomes (
                    job_id, platform, state, post_id, post_url, error, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (job_id, platform) DO UPDATE SET
                    state = excluded.state,
                    post_id = excluded.post_id,
                    post_url = excluded.post_url,
                    error = excluded.error,
                    updated_at = excluded.updated_at
                """,
                (
                    job_id,
                    o["platform"],
                    o.get("state", "queued"),
                    o.get("post_id", ""),
                    o.get("post_url", ""),
                    o.get("error", ""),
                    now,
                ),
            )
    return get_job(job_id)


def mark_job_cancelled(job_id: str, note: str = "") -> dict[str, Any] | None:
    existing = get_job(job_id)
    if not existing:
        return None
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE job_outcomes
            SET state = 'cancelled', error = '', updated_at = ?
            WHERE job_id = ? AND state != 'published'
            """,
            (now, job_id),
        )
        outcomes = conn.execute(
            "SELECT * FROM job_outcomes WHERE job_id = ?", (job_id,)
        ).fetchall()
        has_published = any(str(o["state"]) == "published" for o in outcomes)
        overall = "partial" if has_published else "cancelled"
        conn.execute(
            """
            UPDATE publish_jobs
            SET overall_state = ?, error_message = ?, updated_at = ?
            WHERE id = ?
            """,
            (overall, note.strip(), now, job_id),
        )
    return get_job(job_id)


def delete_job(job_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM publish_jobs WHERE id = ?", (job_id,))
        return cur.rowcount > 0


def get_settings() -> dict[str, str]:
    with get_conn() as conn:
        rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
    return {r["key"]: r["value"] for r in rows}


def update_settings(values: dict[str, Any]) -> dict[str, str]:
    allowed = {
        "default_provider",
        "default_hashtags",
        "default_tiktok_privacy",
        "default_instagram_share_to_feed",
        "default_timezone",
        "monitor_interval_minutes",
        "live_webhook_url",
        "discord_campaign_channel_id",
        "discord_bot_token",
        "remote_vps_url",
        "remote_vps_token",
    }
    with get_conn() as conn:
        for k, v in values.items():
            if k in allowed:
                conn.execute(
                    "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
                    (k, str(v)),
                )
    return get_settings()


# ---- Clip Jobs & Local GPU Worker Heartbeats -------------------------------


def _serialize_clip_job(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "youtube_url": row["youtube_url"],
        "video_id": row["video_id"],
        "title": row["title"],
        "thumbnail_url": row["thumbnail_url"],
        "source_mode": row["source_mode"],
        "start_time": row["start_time"],
        "end_time": row["end_time"],
        "live_duration": int(row["live_duration"] or 0),
        "target_clips": int(row["target_clips"] or 4),
        "aspect_ratio": row["aspect_ratio"],
        "clip_style": row["clip_style"] if "clip_style" in row.keys() else "clean",
        "notes": row["notes"],
        "state": row["state"],
        "progress_pct": int(row["progress_pct"] or 0),
        "status_message": row["status_message"],
        "result_clips": json.loads(row["result_clips_json"] or "[]"),
        "worker_name": row["worker_name"],
        "error_message": row["error_message"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def create_clip_job(
    *,
    youtube_url: str,
    video_id: str = "",
    title: str = "",
    thumbnail_url: str = "",
    source_mode: str = "video",
    start_time: str = "",
    end_time: str = "",
    live_duration: int = 0,
    target_clips: int = 4,
    aspect_ratio: str = "9:16",
    clip_style: str = "clean",
    notes: str = "",
) -> dict[str, Any]:
    now = utc_now_iso()
    job_id = f"clipjob_{uuid.uuid4().hex[:10]}"
    clean_style = "meme" if clip_style == "meme" else "clean"
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO clip_jobs (
                id, youtube_url, video_id, title, thumbnail_url,
                source_mode, start_time, end_time, live_duration,
                target_clips, aspect_ratio, clip_style, notes, state, progress_pct,
                status_message, result_clips_json, worker_name, error_message,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, 'Menunggu laptop aktif', '[]', '', '', ?, ?)
            """,
            (
                job_id,
                youtube_url.strip(),
                video_id.strip(),
                title.strip(),
                thumbnail_url.strip(),
                source_mode,
                start_time.strip(),
                end_time.strip(),
                max(0, int(live_duration)),
                max(1, min(12, int(target_clips))),
                aspect_ratio,
                clean_style,
                notes.strip(),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM clip_jobs WHERE id = ?", (job_id,)).fetchone()
    return _serialize_clip_job(row)


def list_clip_jobs(*, state: str = "", limit: int = 100) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if state and state != "all":
        clauses.append("state = ?")
        params.append(state)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(limit)
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT * FROM clip_jobs {where} ORDER BY created_at DESC LIMIT ?",
            params,
        ).fetchall()
    return [_serialize_clip_job(r) for r in rows]


def get_clip_job(job_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM clip_jobs WHERE id = ?", (job_id,)).fetchone()
    return _serialize_clip_job(row) if row else None


def claim_next_clip_job(worker_name: str) -> dict[str, Any] | None:
    now = utc_now_iso()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM clip_jobs WHERE state = 'queued' ORDER BY created_at ASC LIMIT 1"
        ).fetchone()
        if not row:
            return None
        conn.execute(
            """
            UPDATE clip_jobs
            SET state = 'downloading',
                progress_pct = 5,
                status_message = 'Diambil oleh worker laptop, mulai mengunduh video',
                worker_name = ?,
                error_message = '',
                updated_at = ?
            WHERE id = ? AND state = 'queued'
            """,
            (worker_name.strip() or "laptop-worker", now, row["id"]),
        )
        updated = conn.execute("SELECT * FROM clip_jobs WHERE id = ?", (row["id"],)).fetchone()
    return _serialize_clip_job(updated) if updated else None


def update_clip_job(job_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    allowed = {
        "title",
        "state",
        "progress_pct",
        "status_message",
        "result_clips_json",
        "worker_name",
        "error_message",
    }
    clean: dict[str, Any] = {}
    for k, v in updates.items():
        if k not in allowed:
            continue
        if k == "result_clips_json" and isinstance(v, list):
            clean[k] = json.dumps(v)
        elif k == "progress_pct":
            clean[k] = max(0, min(100, int(v)))
        else:
            clean[k] = v
    if not clean:
        return get_clip_job(job_id)
    clean["updated_at"] = utc_now_iso()
    with get_conn() as conn:
        assignments = ", ".join(f"{k} = ?" for k in clean)
        params = list(clean.values()) + [job_id]
        conn.execute(f"UPDATE clip_jobs SET {assignments} WHERE id = ?", params)
        row = conn.execute("SELECT * FROM clip_jobs WHERE id = ?", (job_id,)).fetchone()
    return _serialize_clip_job(row) if row else None


def append_clip_job_result(job_id: str, clip_info: dict[str, Any]) -> dict[str, Any] | None:
    job = get_clip_job(job_id)
    if not job:
        return None
    results = list(job["result_clips"])
    results.append(clip_info)
    return update_clip_job(job_id, {"result_clips_json": results})


def retry_clip_job(job_id: str) -> dict[str, Any] | None:
    return update_clip_job(
        job_id,
        {
            "state": "queued",
            "progress_pct": 0,
            "status_message": "Dikembalikan ke antrean, menunggu laptop aktif",
            "error_message": "",
        },
    )


def delete_clip_job(job_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM clip_jobs WHERE id = ?", (job_id,))
        return cur.rowcount > 0


def upsert_worker_heartbeat(
    *,
    worker_name: str,
    hostname: str = "",
    gpu_info: str = "",
    current_job_id: str = "",
) -> dict[str, Any]:
    now = utc_now_iso()
    clean_name = worker_name.strip() or "laptop-worker"
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO worker_heartbeats (
                worker_name, hostname, gpu_info, current_job_id, last_seen_at
            ) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(worker_name) DO UPDATE SET
                hostname = excluded.hostname,
                gpu_info = excluded.gpu_info,
                current_job_id = excluded.current_job_id,
                last_seen_at = excluded.last_seen_at
            """,
            (clean_name, hostname.strip(), gpu_info.strip(), current_job_id.strip(), now),
        )
    return {
        "worker_name": clean_name,
        "hostname": hostname.strip(),
        "gpu_info": gpu_info.strip(),
        "current_job_id": current_job_id.strip(),
        "last_seen_at": now,
        "online": True,
    }


def list_workers() -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM worker_heartbeats ORDER BY last_seen_at DESC"
        ).fetchall()
    workers: list[dict[str, Any]] = []
    for r in rows:
        online = False
        try:
            seen = datetime.fromisoformat(r["last_seen_at"])
            online = (now - seen).total_seconds() <= 90
        except Exception:
            online = False
        workers.append(
            {
                "worker_name": r["worker_name"],
                "hostname": r["hostname"],
                "gpu_info": r["gpu_info"],
                "current_job_id": r["current_job_id"],
                "last_seen_at": r["last_seen_at"],
                "online": online,
            }
        )
    return workers


# ---- Clip Upload Status Index & Manual Markers -----------------------------


def get_clip_upload_index() -> dict[str, dict[str, Any]]:
    """Index status upload per clip_key ('local:<rel>' atau 'upload:<name>')."""
    index: dict[str, dict[str, Any]] = {}
    with get_conn() as conn:
        jobs = conn.execute(
            """
            SELECT id, source_type, video_path, overall_state, created_at, updated_at
            FROM publish_jobs
            ORDER BY updated_at DESC
            """
        ).fetchall()
        for job in jobs:
            key = f"{job['source_type']}:{job['video_path']}"
            entry = index.setdefault(
                key,
                {
                    "uploaded_platforms": set(),
                    "scheduled_platforms": set(),
                    "last_uploaded_at": "",
                    "manual_uploaded": False,
                    "channel_override": "",
                },
            )
            outcomes = conn.execute(
                "SELECT platform, state, updated_at FROM job_outcomes WHERE job_id = ?",
                (job["id"],),
            ).fetchall()
            for o in outcomes:
                st = str(o["state"] or "")
                plat = str(o["platform"] or "")
                if st == "published" and plat:
                    entry["uploaded_platforms"].add(plat)
                    if not entry["last_uploaded_at"] or o["updated_at"] > entry["last_uploaded_at"]:
                        entry["last_uploaded_at"] = o["updated_at"]
                elif st in ("queued", "processing", "scheduled") and plat:
                    entry["scheduled_platforms"].add(plat)

        markers = conn.execute("SELECT * FROM clip_markers").fetchall()
        for m in markers:
            key = str(m["clip_key"])
            entry = index.setdefault(
                key,
                {
                    "uploaded_platforms": set(),
                    "scheduled_platforms": set(),
                    "last_uploaded_at": "",
                    "manual_uploaded": False,
                    "channel_override": "",
                },
            )
            entry["manual_uploaded"] = bool(m["manual_uploaded"])
            entry["channel_override"] = str(m["channel_override"] or "").strip()
            if entry["manual_uploaded"] and not entry["last_uploaded_at"]:
                entry["last_uploaded_at"] = str(m["updated_at"] or "")

    normalized: dict[str, dict[str, Any]] = {}
    for key, val in index.items():
        pub_plats = sorted(val["uploaded_platforms"])
        sched_plats = sorted(val["scheduled_platforms"] - val["uploaded_platforms"])
        normalized[key] = {
            "is_uploaded": bool(pub_plats) or bool(val["manual_uploaded"]),
            "manual_uploaded": bool(val["manual_uploaded"]),
            "uploaded_platforms": pub_plats,
            "scheduled_platforms": sched_plats,
            "last_uploaded_at": val["last_uploaded_at"],
            "channel_override": val["channel_override"],
        }
    return normalized


def upsert_clip_marker(
    clip_key: str,
    *,
    manual_uploaded: bool | None = None,
    channel_override: str | None = None,
) -> dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT * FROM clip_markers WHERE clip_key = ?", (clip_key,)
        ).fetchone()
        next_manual = (
            (1 if manual_uploaded else 0)
            if manual_uploaded is not None
            else (int(existing["manual_uploaded"]) if existing else 0)
        )
        next_channel = (
            channel_override.strip()
            if channel_override is not None
            else (str(existing["channel_override"]) if existing else "")
        )
        conn.execute(
            """
            INSERT INTO clip_markers (clip_key, manual_uploaded, channel_override, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(clip_key) DO UPDATE SET
                manual_uploaded = excluded.manual_uploaded,
                channel_override = excluded.channel_override,
                updated_at = excluded.updated_at
            """,
            (clip_key, next_manual, next_channel, now),
        )
    return {
        "clip_key": clip_key,
        "manual_uploaded": bool(next_manual),
        "channel_override": next_channel,
        "updated_at": now,
    }


# ---- Monitored YouTube Live Channels ---------------------------------------


def _serialize_channel(
    row: Any,
    linked_campaigns: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    return {
        "id": row["id"],
        "channel_id": row["channel_id"],
        "name": row["name"],
        "handle": row["handle"],
        "channel_url": row["channel_url"],
        "is_live": bool(row["is_live"]),
        "live_video_id": row["live_video_id"],
        "live_title": row["live_title"],
        "live_url": row["live_url"],
        "live_thumbnail": row["live_thumbnail"],
        "last_notified_video_id": row["last_notified_video_id"],
        "recent_videos": json.loads(row["recent_videos_json"] or "[]"),
        "linked_campaigns": linked_campaigns if linked_campaigns is not None else [],
        "last_checked_at": row["last_checked_at"],
        "last_error": row["last_error"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _linked_campaigns_map(conn: Any) -> dict[str, list[dict[str, str]]]:
    rows = conn.execute(
        """
        SELECT id, title, status, payout_rate, linked_channel_id
        FROM motion_campaigns
        WHERE linked_channel_id != '' AND status != 'closed'
        ORDER BY updated_at DESC
        """
    ).fetchall()
    mapping: dict[str, list[dict[str, str]]] = {}
    for r in rows:
        cid = str(r["linked_channel_id"])
        mapping.setdefault(cid, []).append(
            {
                "id": r["id"],
                "title": r["title"],
                "status": r["status"],
                "payout_rate": r["payout_rate"],
            }
        )
    return mapping


def list_monitored_channels() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM monitored_channels ORDER BY is_live DESC, name ASC"
        ).fetchall()
        camp_map = _linked_campaigns_map(conn)
    return [_serialize_channel(r, camp_map.get(r["id"], [])) for r in rows]


def get_monitored_channel(row_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM monitored_channels WHERE id = ?", (row_id,)
        ).fetchone()
        if not row:
            return None
        camp_map = _linked_campaigns_map(conn)
    return _serialize_channel(row, camp_map.get(row["id"], []))


def upsert_monitored_channel(
    *,
    channel_id: str,
    name: str,
    handle: str,
    channel_url: str,
    status_info: dict[str, Any] | None = None,
) -> dict[str, Any]:
    now = utc_now_iso()
    info = status_info or {}
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM monitored_channels WHERE channel_id = ?", (channel_id,)
        ).fetchone()
        if existing:
            row_id = existing["id"]
            conn.execute(
                """
                UPDATE monitored_channels
                SET name = ?, handle = ?, channel_url = ?,
                    is_live = ?, live_video_id = ?, live_title = ?,
                    live_url = ?, live_thumbnail = ?, recent_videos_json = ?,
                    last_checked_at = ?, last_error = '', updated_at = ?
                WHERE id = ?
                """,
                (
                    name,
                    handle,
                    channel_url,
                    1 if info.get("is_live") else 0,
                    str(info.get("live_video_id") or ""),
                    str(info.get("live_title") or ""),
                    str(info.get("live_url") or ""),
                    str(info.get("live_thumbnail") or ""),
                    json.dumps(info.get("recent_videos") or []),
                    now,
                    now,
                    row_id,
                ),
            )
        else:
            row_id = f"ch_{uuid.uuid4().hex[:10]}"
            conn.execute(
                """
                INSERT INTO monitored_channels (
                    id, channel_id, name, handle, channel_url,
                    is_live, live_video_id, live_title, live_url, live_thumbnail,
                    last_notified_video_id, recent_videos_json, last_checked_at,
                    last_error, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, '', ?, ?)
                """,
                (
                    row_id,
                    channel_id,
                    name,
                    handle,
                    channel_url,
                    1 if info.get("is_live") else 0,
                    str(info.get("live_video_id") or ""),
                    str(info.get("live_title") or ""),
                    str(info.get("live_url") or ""),
                    str(info.get("live_thumbnail") or ""),
                    json.dumps(info.get("recent_videos") or []),
                    now,
                    now,
                    now,
                ),
            )
        row = conn.execute(
            "SELECT * FROM monitored_channels WHERE id = ?", (row_id,)
        ).fetchone()
        camp_map = _linked_campaigns_map(conn)
    return _serialize_channel(row, camp_map.get(row["id"], []))


def update_monitored_channel_scan(
    row_id: str,
    *,
    status_info: dict[str, Any] | None = None,
    last_error: str = "",
    notified_video_id: str | None = None,
) -> dict[str, Any] | None:
    now = utc_now_iso()
    with get_conn() as conn:
        if status_info is not None:
            conn.execute(
                """
                UPDATE monitored_channels
                SET is_live = ?,
                    live_video_id = ?,
                    live_title = ?,
                    live_url = ?,
                    live_thumbnail = ?,
                    recent_videos_json = ?,
                    last_notified_video_id = COALESCE(?, last_notified_video_id),
                    last_checked_at = ?,
                    last_error = ?,
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    1 if status_info.get("is_live") else 0,
                    str(status_info.get("live_video_id") or ""),
                    str(status_info.get("live_title") or ""),
                    str(status_info.get("live_url") or ""),
                    str(status_info.get("live_thumbnail") or ""),
                    json.dumps(status_info.get("recent_videos") or []),
                    notified_video_id,
                    now,
                    last_error,
                    now,
                    row_id,
                ),
            )
        else:
            conn.execute(
                """
                UPDATE monitored_channels
                SET last_checked_at = ?, last_error = ?, updated_at = ?
                WHERE id = ?
                """,
                (now, last_error, now, row_id),
            )
        row = conn.execute(
            "SELECT * FROM monitored_channels WHERE id = ?", (row_id,)
        ).fetchone()
        camp_map = _linked_campaigns_map(conn)
    return _serialize_channel(row, camp_map.get(row["id"], [])) if row else None


def delete_monitored_channel(row_id: str) -> bool:
    with get_conn() as conn:
        conn.execute(
            "UPDATE motion_campaigns SET linked_channel_id = '' WHERE linked_channel_id = ?",
            (row_id,),
        )
        cur = conn.execute("DELETE FROM monitored_channels WHERE id = ?", (row_id,))
        return cur.rowcount > 0


# ---- Motion Clip Campaigns Screener ----------------------------------------


def _serialize_campaign(
    row: Any,
    channel_lookup: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    linked_id = str(row["linked_channel_id"] or "")
    linked_ch = (channel_lookup or {}).get(linked_id) if linked_id else None
    return {
        "id": row["id"],
        "title": row["title"],
        "source_channel": row["source_channel"],
        "status": row["status"],
        "payout_rate": row["payout_rate"],
        "min_views": row["min_views"],
        "max_payout": row["max_payout"],
        "budget_info": row["budget_info"],
        "platforms": json.loads(row["platforms_json"] or "[]"),
        "requirements": row["requirements"],
        "deadline": row["deadline"],
        "source_url": row["source_url"],
        "campaign_url": row["campaign_url"],
        "raw_brief": row["raw_brief"],
        "linked_channel_id": linked_id,
        "linked_channel_name": linked_ch["name"] if linked_ch else "",
        "linked_channel_is_live": bool(linked_ch["is_live"]) if linked_ch else False,
        "external_message_id": row["external_message_id"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _channel_lookup_map(conn: Any) -> dict[str, dict[str, Any]]:
    rows = conn.execute(
        "SELECT id, name, is_live FROM monitored_channels"
    ).fetchall()
    return {
        r["id"]: {"id": r["id"], "name": r["name"], "is_live": bool(r["is_live"])}
        for r in rows
    }


def list_motion_campaigns(status: str = "") -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if status and status != "all":
        clauses.append("status = ?")
        params.append(status)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_conn() as conn:
        rows = conn.execute(
            f"""
            SELECT * FROM motion_campaigns
            {where}
            ORDER BY
                CASE status
                    WHEN 'joined' THEN 0
                    WHEN 'active' THEN 1
                    WHEN 'watching' THEN 2
                    ELSE 3
                END ASC,
                updated_at DESC
            """,
            params,
        ).fetchall()
        ch_map = _channel_lookup_map(conn)
    return [_serialize_campaign(r, ch_map) for r in rows]


def get_motion_campaign(campaign_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM motion_campaigns WHERE id = ?", (campaign_id,)
        ).fetchone()
        if not row:
            return None
        ch_map = _channel_lookup_map(conn)
    return _serialize_campaign(row, ch_map)


def create_motion_campaign(
    *,
    title: str,
    source_channel: str = "Discord Motion Clip",
    status: str = "active",
    payout_rate: str = "",
    min_views: str = "",
    max_payout: str = "",
    budget_info: str = "",
    platforms: list[str] | None = None,
    requirements: str = "",
    deadline: str = "",
    source_url: str = "",
    campaign_url: str = "",
    raw_brief: str = "",
    linked_channel_id: str = "",
    external_message_id: str = "",
) -> dict[str, Any]:
    now = utc_now_iso()
    cid = f"cmp_{uuid.uuid4().hex[:10]}"
    clean_status = status if status in ("active", "watching", "joined", "closed") else "active"
    clean_platforms = [
        p.lower() for p in (platforms or ["tiktok", "instagram"])
        if p.lower() in ("tiktok", "instagram", "youtube")
    ] or ["tiktok", "instagram"]
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO motion_campaigns (
                id, title, source_channel, status, payout_rate, min_views,
                max_payout, budget_info, platforms_json, requirements, deadline,
                source_url, campaign_url, raw_brief, linked_channel_id,
                external_message_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cid,
                title.strip() or "Campaign Motion Clip",
                source_channel.strip() or "Discord Motion Clip",
                clean_status,
                payout_rate.strip(),
                min_views.strip(),
                max_payout.strip(),
                budget_info.strip(),
                json.dumps(clean_platforms),
                requirements.strip(),
                deadline.strip(),
                source_url.strip(),
                campaign_url.strip(),
                raw_brief.strip(),
                linked_channel_id.strip(),
                external_message_id.strip(),
                now,
                now,
            ),
        )
        row = conn.execute(
            "SELECT * FROM motion_campaigns WHERE id = ?", (cid,)
        ).fetchone()
        ch_map = _channel_lookup_map(conn)
    return _serialize_campaign(row, ch_map)


def upsert_motion_campaign_external(data: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    """Simpan campaign dari sinkronisasi Discord/webhook tanpa duplikasi berdasarkan external_message_id."""
    ext_id = str(data.get("external_message_id") or "").strip()
    if ext_id:
        with get_conn() as conn:
            existing = conn.execute(
                "SELECT * FROM motion_campaigns WHERE external_message_id = ?",
                (ext_id,),
            ).fetchone()
            if existing:
                ch_map = _channel_lookup_map(conn)
                return _serialize_campaign(existing, ch_map), False

    created = create_motion_campaign(
        title=str(data.get("title") or "Campaign Motion Clip"),
        source_channel=str(data.get("source_channel") or "Discord Motion Clip"),
        status=str(data.get("status") or "active"),
        payout_rate=str(data.get("payout_rate") or ""),
        min_views=str(data.get("min_views") or ""),
        max_payout=str(data.get("max_payout") or ""),
        budget_info=str(data.get("budget_info") or ""),
        platforms=list(data.get("platforms") or ["tiktok", "instagram"]),
        requirements=str(data.get("requirements") or ""),
        deadline=str(data.get("deadline") or ""),
        source_url=str(data.get("source_url") or ""),
        campaign_url=str(data.get("campaign_url") or ""),
        raw_brief=str(data.get("raw_brief") or ""),
        linked_channel_id=str(data.get("linked_channel_id") or ""),
        external_message_id=ext_id,
    )
    return created, True


def update_motion_campaign(campaign_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    allowed = {
        "title",
        "source_channel",
        "status",
        "payout_rate",
        "min_views",
        "max_payout",
        "budget_info",
        "platforms",
        "requirements",
        "deadline",
        "source_url",
        "campaign_url",
        "raw_brief",
        "linked_channel_id",
    }
    clean: dict[str, Any] = {}
    for k, v in updates.items():
        if k not in allowed or v is None:
            continue
        if k == "platforms" and isinstance(v, list):
            clean["platforms_json"] = json.dumps(
                [p.lower() for p in v if str(p).lower() in ("tiktok", "instagram", "youtube")]
                or ["tiktok", "instagram"]
            )
        elif k == "status":
            if str(v) in ("active", "watching", "joined", "closed"):
                clean["status"] = str(v)
        else:
            clean[k] = str(v).strip()

    if not clean:
        return get_motion_campaign(campaign_id)

    clean["updated_at"] = utc_now_iso()
    sets = ", ".join(f"{k} = ?" for k in clean)
    vals = list(clean.values()) + [campaign_id]
    with get_conn() as conn:
        cur = conn.execute(f"UPDATE motion_campaigns SET {sets} WHERE id = ?", vals)
        if cur.rowcount == 0:
            return None
        row = conn.execute(
            "SELECT * FROM motion_campaigns WHERE id = ?", (campaign_id,)
        ).fetchone()
        ch_map = _channel_lookup_map(conn)
    return _serialize_campaign(row, ch_map) if row else None


def delete_motion_campaign(campaign_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM motion_campaigns WHERE id = ?", (campaign_id,))
        return cur.rowcount > 0




