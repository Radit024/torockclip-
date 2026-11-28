export type ProviderName = "woopsocial" | "uploadpost";

export interface SocialAccountItem {
  id: string;
  platform: string;
  handle: string;
}

export interface AccountProfile {
  id: string;
  name: string;
  provider: ProviderName;
  api_key_masked: string;
  has_api_key: boolean;
  external_id: string;
  connected_platforms: string[];
  social_accounts: SocialAccountItem[];
  is_default: boolean;
  last_checked_at: string;
  status: string;
  status_message: string;
  created_at: string;
  updated_at: string;
}

export interface ClipItem {
  id: string;
  source_type: "local" | "upload";
  project_id: string;
  channel: string;
  folder: string;
  filename: string;
  rel_path: string;
  size_bytes: number;
  duration_sec: number | null;
  modified_at: string;
  title: string;
  caption: string;
  video_url: string;
  cover_url: string;
  cover_rel_path: string;
  is_uploaded: boolean;
  manual_uploaded: boolean;
  uploaded_platforms: string[];
  scheduled_platforms: string[];
  last_uploaded_at: string;
}

export interface JobOutcome {
  platform: string;
  state: "queued" | "processing" | "published" | "failed" | "skipped";
  post_id: string;
  post_url: string;
  error: string;
  updated_at: string;
}

export interface PublishJob {
  id: string;
  account_id: string;
  account_name: string;
  provider: ProviderName;
  source_type: string;
  video_path: string;
  video_name: string;
  cover_path: string;
  title: string;
  caption: string;
  tiktok_caption: string;
  instagram_caption: string;
  platforms: string[];
  options: Record<string, unknown>;
  scheduled_for: string;
  request_id: string;
  media_id: string;
  overall_state: "queued" | "processing" | "scheduled" | "published" | "failed" | "partial";
  error_message: string;
  created_at: string;
  updated_at: string;
  outcomes: JobOutcome[];
}

export interface AuthStatus {
  auth_required: boolean;
  authenticated: boolean;
  local_projects_available: boolean;
  max_upload_mb: number;
}

export interface AppSettings {
  default_provider: string;
  default_hashtags: string;
  default_tiktok_privacy: string;
  default_instagram_share_to_feed: string;
  default_timezone: string;
  monitor_interval_minutes: string;
  live_webhook_url: string;
}

export interface RecentChannelVideo {
  video_id: string;
  title: string;
  url: string;
  published_at: string;
  thumbnail_url: string;
}

export interface MonitoredChannel {
  id: string;
  channel_id: string;
  name: string;
  handle: string;
  channel_url: string;
  is_live: boolean;
  live_video_id: string;
  live_title: string;
  live_url: string;
  live_thumbnail: string;
  last_notified_video_id: string;
  recent_videos: RecentChannelVideo[];
  last_checked_at: string;
  last_error: string;
  created_at: string;
  updated_at: string;
}

export interface ClipJobResultItem {
  filename: string;
  title: string;
  video_url: string;
  cover_url: string;
}

export interface ClipJob {
  id: string;
  youtube_url: string;
  video_id: string;
  title: string;
  thumbnail_url: string;
  source_mode: "video" | "live";
  start_time: string;
  end_time: string;
  live_duration: number;
  target_clips: number;
  aspect_ratio: "9:16" | "16:9";
  clip_style: "clean" | "meme";
  notes: string;
  state: "queued" | "downloading" | "transcribing" | "rendering" | "uploading" | "completed" | "failed";
  progress_pct: number;
  status_message: string;
  result_clips: ClipJobResultItem[];
  worker_name: string;
  error_message: string;
  created_at: string;
  updated_at: string;
}

export interface WorkerStatus {
  worker_name: string;
  hostname: string;
  gpu_info: string;
  current_job_id: string;
  last_seen_at: string;
  online: boolean;
}

export const API_BASE = (
  (import.meta.env.VITE_API_URL as string | undefined) || ""
).replace(/\/+$/, "");

export function apiUrl(path: string): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    credentials: "include",
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
    ...init,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }
  if (!res.ok) {
    const msg =
      typeof data.detail === "string"
        ? data.detail
        : "Permintaan gagal diproses server. Periksa koneksi lalu coba lagi.";
    throw new ApiError(msg, res.status);
  }
  return data as T;
}

export const api = {
  authStatus: () => request<AuthStatus>("/api/auth/status"),
  login: (password: string) =>
    request<{ authenticated: boolean }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  logout: () =>
    request<{ authenticated: boolean }>("/api/auth/logout", {
      method: "POST",
    }),

  listAccounts: () => request<{ accounts: AccountProfile[] }>("/api/accounts"),
  createAccount: (payload: {
    name: string;
    provider: ProviderName;
    api_key: string;
    external_id?: string;
    is_default?: boolean;
  }) =>
    request<{ account: AccountProfile }>("/api/accounts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAccount: (
    id: string,
    payload: { name?: string; api_key?: string; external_id?: string; is_default?: boolean }
  ) =>
    request<{ account: AccountProfile }>(`/api/accounts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  syncAccount: (id: string) =>
    request<{ account: AccountProfile }>(`/api/accounts/${id}/sync`, {
      method: "POST",
    }),
  getConnectUrl: (id: string, platform: string) =>
    request<{ url: string }>(`/api/accounts/${id}/connect-url`, {
      method: "POST",
      body: JSON.stringify({ platform }),
    }),
  deleteAccount: (id: string) =>
    request<{ deleted: boolean }>(`/api/accounts/${id}`, {
      method: "DELETE",
    }),

  listClips: async () => {
    const res = await request<{
      local_available: boolean;
      local_clips: ClipItem[];
      uploaded_clips: ClipItem[];
      channels: string[];
    }>("/api/clips");
    const resolveClip = (c: ClipItem): ClipItem => ({
      ...c,
      video_url: apiUrl(c.video_url),
      cover_url: c.cover_url ? apiUrl(c.cover_url) : "",
    });
    return {
      ...res,
      local_clips: res.local_clips.map(resolveClip),
      uploaded_clips: res.uploaded_clips.map(resolveClip),
    };
  },
  updateClipMarker: (payload: {
    clip_key: string;
    manual_uploaded?: boolean;
    channel_override?: string;
  }) =>
    request<{
      marker: {
        clip_key: string;
        manual_uploaded: boolean;
        channel_override: string;
        updated_at: string;
      };
    }>("/api/clips/marker", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  uploadClip: (
    video: File,
    cover: File | null,
    onProgress?: (percent: number) => void,
    channel?: string
  ): Promise<{ clip: ClipItem }> =>
    new Promise((resolve, reject) => {
      const form = new FormData();
      form.append("video", video);
      if (cover) form.append("cover", cover);
      if (channel && channel.trim()) form.append("channel", channel.trim());
      const xhr = new XMLHttpRequest();
      xhr.open("POST", apiUrl("/api/clips/upload"));
      xhr.withCredentials = true;
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300) {
            const clip = (json as { clip: ClipItem }).clip;
            resolve({
              clip: {
                ...clip,
                video_url: apiUrl(clip.video_url),
                cover_url: clip.cover_url ? apiUrl(clip.cover_url) : "",
              },
            });
          } else {
            reject(
              new ApiError(
                json.detail || "Gagal mengunggah file video.",
                xhr.status
              )
            );
          }
        } catch {
          reject(new ApiError("Respons unggahan tidak valid.", xhr.status));
        }
      };
      xhr.onerror = () =>
        reject(new ApiError("Koneksi terputus saat mengunggah video.", 0));
      xhr.send(form);
    }),
  deleteUploadedClip: (filename: string) =>
    request<{ deleted: boolean }>(
      `/api/clips/upload/${encodeURIComponent(filename)}`,
      { method: "DELETE" }
    ),

  publish: (payload: {
    account_ids: string[];
    source_type: "local" | "upload";
    rel_path: string;
    cover_rel_path: string;
    embed_cover_intro: boolean;
    platforms: string[];
    title: string;
    caption: string;
    tiktok_caption: string;
    instagram_caption: string;
    scheduled_for: string;
    tiktok_privacy: string;
    tiktok_allow_comment: boolean;
    tiktok_allow_duet: boolean;
    tiktok_allow_stitch: boolean;
    instagram_share_to_feed: boolean;
    first_comment: string;
  }) =>
    request<{ jobs: PublishJob[]; errors: Array<{ account_name?: string; error: string }> }>(
      "/api/publish",
      { method: "POST", body: JSON.stringify(payload) }
    ),

  listJobs: (params?: { account_id?: string; state?: string }) => {
    const q = new URLSearchParams();
    if (params?.account_id) q.set("account_id", params.account_id);
    if (params?.state && params.state !== "all") q.set("state", params.state);
    const qs = q.toString();
    return request<{ jobs: PublishJob[] }>(`/api/jobs${qs ? `?${qs}` : ""}`);
  },
  refreshJob: (id: string) =>
    request<{ job: PublishJob }>(`/api/jobs/${id}/refresh`, { method: "POST" }),
  retryJob: (id: string) =>
    request<{ job: PublishJob }>(`/api/jobs/${id}/retry`, { method: "POST" }),
  deleteJob: (id: string) =>
    request<{ deleted: boolean }>(`/api/jobs/${id}`, { method: "DELETE" }),

  getSettings: () =>
    request<{
      settings: AppSettings;
      password_protected: boolean;
      worker_token_configured: boolean;
      workers: WorkerStatus[];
      projects_dir: string;
      local_projects_available: boolean;
    }>("/api/settings"),
  saveSettings: (payload: Partial<AppSettings>) =>
    request<{ settings: AppSettings }>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  listMonitoredChannels: () =>
    request<{ channels: MonitoredChannel[]; interval_minutes: number }>(
      "/api/monitor/channels"
    ),
  addMonitoredChannel: (channel: string) =>
    request<{ channel: MonitoredChannel }>("/api/monitor/channels", {
      method: "POST",
      body: JSON.stringify({ channel }),
    }),
  scanAllMonitoredChannels: () =>
    request<{ channels: MonitoredChannel[] }>("/api/monitor/scan", {
      method: "POST",
    }),
  scanMonitoredChannel: (id: string) =>
    request<{ channel: MonitoredChannel }>(`/api/monitor/channels/${id}/scan`, {
      method: "POST",
    }),
  deleteMonitoredChannel: (id: string) =>
    request<{ deleted: boolean }>(`/api/monitor/channels/${id}`, {
      method: "DELETE",
    }),
};
