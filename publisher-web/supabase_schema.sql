-- Autoclip Desk - Skema Postgres untuk Supabase
-- Jalankan langsung di Supabase SQL Editor (atau lewat backend/db.py saat startup)
-- Semua tabel mengaktifkan Row Level Security (RLS) tanpa policy anon/authenticated
-- karena menyimpan API key aggregator & bot token; hanya backend FastAPI via DATABASE_URL yang mengakses.

CREATE TABLE IF NOT EXISTS public.accounts (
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

CREATE TABLE IF NOT EXISTS public.publish_jobs (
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

CREATE TABLE IF NOT EXISTS public.job_outcomes (
    id SERIAL PRIMARY KEY,
    job_id TEXT NOT NULL REFERENCES public.publish_jobs(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'queued',
    post_id TEXT NOT NULL DEFAULT '',
    post_url TEXT NOT NULL DEFAULT '',
    error TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    UNIQUE(job_id, platform)
);

CREATE TABLE IF NOT EXISTS public.app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.clip_jobs (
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

CREATE TABLE IF NOT EXISTS public.worker_heartbeats (
    worker_name TEXT PRIMARY KEY,
    hostname TEXT NOT NULL DEFAULT '',
    gpu_info TEXT NOT NULL DEFAULT '',
    current_job_id TEXT NOT NULL DEFAULT '',
    last_seen_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.clip_markers (
    clip_key TEXT PRIMARY KEY,
    manual_uploaded INTEGER NOT NULL DEFAULT 0,
    channel_override TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.monitored_channels (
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

CREATE TABLE IF NOT EXISTS public.motion_campaigns (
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

CREATE INDEX IF NOT EXISTS idx_publish_jobs_created_at ON public.publish_jobs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_outcomes_job_id ON public.job_outcomes (job_id);
CREATE INDEX IF NOT EXISTS idx_clip_jobs_state_created ON public.clip_jobs (state, created_at);
CREATE INDEX IF NOT EXISTS idx_motion_campaigns_ext_msg ON public.motion_campaigns (external_message_id);

-- Aktifkan Row Level Security (RLS) pada semua tabel publik
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.publish_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_outcomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clip_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_heartbeats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clip_markers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitored_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.motion_campaigns ENABLE ROW LEVEL SECURITY;
