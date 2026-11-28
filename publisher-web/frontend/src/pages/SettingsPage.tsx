import { FormEvent, useEffect, useState } from "react";
import { api, ApiError, AppSettings } from "../api/client";
import { StatusIndicator } from "../components/StatusIndicator";

interface SettingsPageProps {
  theme: "light" | "dark";
  onChangeTheme: (theme: "light" | "dark") => void;
  settings: AppSettings | null;
  passwordProtected: boolean;
  workerTokenConfigured: boolean;
  projectsDir: string;
  localAvailable: boolean;
  onSettingsSaved: (next: AppSettings) => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function SettingsPage({
  theme,
  onChangeTheme,
  settings,
  passwordProtected,
  workerTokenConfigured,
  projectsDir,
  localAvailable,
  onSettingsSaved,
  onNotify,
}: SettingsPageProps) {
  const [defaultHashtags, setDefaultHashtags] = useState("");
  const [defaultPrivacy, setDefaultPrivacy] = useState("PUBLIC_TO_EVERYONE");
  const [shareToFeed, setShareToFeed] = useState(true);
  const [liveWebhookUrl, setLiveWebhookUrl] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setDefaultHashtags(settings.default_hashtags || "");
      setDefaultPrivacy(settings.default_tiktok_privacy || "PUBLIC_TO_EVERYONE");
      setShareToFeed(settings.default_instagram_share_to_feed !== "false");
      setLiveWebhookUrl(settings.live_webhook_url || "");
    }
  }, [settings]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.saveSettings({
        default_hashtags: defaultHashtags.trim(),
        default_tiktok_privacy: defaultPrivacy,
        default_instagram_share_to_feed: shareToFeed ? "true" : "false",
        live_webhook_url: liveWebhookUrl.trim(),
      });
      onSettingsSaved(res.settings);
      onNotify("Pengaturan disimpan", "success");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menyimpan pengaturan",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="page-title">Pengaturan</h1>
          <p className="page-subtitle">
            Atur tampilan, bawaan caption, dan periksa kesiapan server untuk mode lokal maupun deploy website.
          </p>
        </div>
      </header>

      <div className="list-stack" style={{ maxWidth: 680 }}>
        <section className="card">
          <h2 className="card-title">Tampilan Antarmuka</h2>
          <div className="field-group">
            <span className="section-label">Tema Warna</span>
            <div className="segmented" role="radiogroup" aria-label="Pilih tema warna">
              <button
                type="button"
                role="radio"
                aria-checked={theme === "light"}
                className={`segmented-option ${theme === "light" ? "is-active" : ""}`}
                onClick={() => onChangeTheme("light")}
              >
                Mode Terang
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={theme === "dark"}
                className={`segmented-option ${theme === "dark" ? "is-active" : ""}`}
                onClick={() => onChangeTheme("dark")}
              >
                Mode Gelap
              </button>
            </div>
          </div>
        </section>

        <form className="card" onSubmit={handleSave}>
          <h2 className="card-title">Bawaan Upload</h2>

          <div className="field-group">
            <label htmlFor="default-hashtags-input" className="section-label">
              Hashtag Bawaan
            </label>
            <input
              id="default-hashtags-input"
              type="text"
              className="input-box"
              value={defaultHashtags}
              onChange={(e) => setDefaultHashtags(e.target.value)}
              placeholder="#fyp #reels #tiktokindonesia"
            />
            <p className="field-hint">
              Otomatis diisi ketika klip tidak memiliki file captions.md.
            </p>
          </div>

          <div className="field-group">
            <span className="section-label">Privasi TikTok Bawaan</span>
            <div className="segmented" role="radiogroup" aria-label="Privasi TikTok bawaan">
              {[
                { value: "PUBLIC_TO_EVERYONE", label: "Publik" },
                { value: "MUTUAL_FOLLOW_FRIENDS", label: "Teman" },
                { value: "SELF_ONLY", label: "Pribadi" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={defaultPrivacy === opt.value}
                  className={`segmented-option ${defaultPrivacy === opt.value ? "is-active" : ""}`}
                  onClick={() => setDefaultPrivacy(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="toggle-row" style={{ marginBottom: 20 }}>
            <span style={{ fontSize: "var(--text-ui)" }}>
              Tampilkan Instagram Reels ke Feed secara bawaan
            </span>
            <span className="toggle-control">
              <input
                type="checkbox"
                role="switch"
                className="toggle-input"
                checked={shareToFeed}
                onChange={(e) => setShareToFeed(e.target.checked)}
                aria-label="Tampilkan Instagram Reels ke Feed secara bawaan"
              />
              <span className="toggle-track" aria-hidden="true">
                <span className="toggle-thumb" />
              </span>
            </span>
          </label>

          <div className="field-group" style={{ marginBottom: 20 }}>
            <label htmlFor="live-webhook-input" className="section-label">
              Discord Webhook Notifikasi Live (opsional)
            </label>
            <input
              id="live-webhook-input"
              type="url"
              className="input-box"
              value={liveWebhookUrl}
              onChange={(e) => setLiveWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
            />
            <p className="field-hint">
              Jika diisi, server otomatis mengirim pemberitahuan saat channel yang dipantau mulai live di YouTube.
            </p>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
        </form>

        <section className="card">
          <h2 className="card-title">Status Lingkungan &amp; Deploy Website</h2>
          <div className="list-stack" style={{ gap: 12 }}>
            <div className="outcome-row">
              <span style={{ fontSize: "var(--text-ui)" }}>Proteksi Kata Sandi Website</span>
              <StatusIndicator
                state={passwordProtected ? "connected" : "queued"}
                customLabel={
                  passwordProtected
                    ? "Aktif (DASHBOARD_PASSWORD terpasang)"
                    : "Nonaktif (mode lokal)"
                }
              />
            </div>
            <div className="outcome-row">
              <span style={{ fontSize: "var(--text-ui)" }}>Token Sync Klip Laptop</span>
              <StatusIndicator
                state={workerTokenConfigured ? "connected" : "queued"}
                customLabel={
                  workerTokenConfigured
                    ? "Aktif (WORKER_TOKEN terpasang)"
                    : "Terbuka (mode lokal)"
                }
              />
            </div>
            <div className="outcome-row">
              <span style={{ fontSize: "var(--text-ui)" }}>Folder Klip Lokal</span>
              <StatusIndicator
                state={localAvailable ? "connected" : "unchecked"}
                customLabel={localAvailable ? "Terdeteksi" : "Tidak tersedia (pakai unggah / sync laptop)"}
              />
            </div>
            <p className="field-hint" style={{ marginTop: 4 }}>
              Untuk mengirim klip hasil render dari laptop ke website VPS, jalankan <code>.\start-worker.ps1 -Server https://api.domainkamu.com -Token WORKER_TOKEN -SyncDir D:\Autoclip\projects\...</code>. Lokasi proyek lokal: <span className="mono-text">{projectsDir || "-"}</span>.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
