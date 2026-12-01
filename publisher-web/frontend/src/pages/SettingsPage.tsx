import { FormEvent, useEffect, useState } from "react";
import { api, ApiError, AppSettings } from "../api/client";
import { StatusIndicator } from "../components/StatusIndicator";

interface SettingsPageProps {
  theme: "light" | "dark";
  onChangeTheme: (theme: "light" | "dark") => void;
  settings: AppSettings | null;
  passwordProtected: boolean;
  workerTokenConfigured: boolean;
  discordBotTokenConfigured: boolean;
  discordBotTokenMasked: string;
  discordSyncReady: boolean;
  supabaseConnected: boolean;
  remoteVpsTokenConfigured: boolean;
  remoteVpsTokenMasked: string;
  vpsPushReady: boolean;
  projectsDir: string;
  localAvailable: boolean;
  onSettingsSaved: (
    next: AppSettings,
    meta?: {
      discordBotTokenConfigured: boolean;
      discordBotTokenMasked: string;
      discordSyncReady: boolean;
      remoteVpsTokenConfigured: boolean;
      remoteVpsTokenMasked: string;
      vpsPushReady: boolean;
    }
  ) => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function SettingsPage({
  theme,
  onChangeTheme,
  settings,
  passwordProtected,
  workerTokenConfigured,
  discordBotTokenConfigured,
  discordBotTokenMasked,
  discordSyncReady,
  supabaseConnected,
  remoteVpsTokenConfigured,
  remoteVpsTokenMasked,
  vpsPushReady,
  projectsDir,
  localAvailable,
  onSettingsSaved,
  onNotify,
}: SettingsPageProps) {
  const [defaultHashtags, setDefaultHashtags] = useState("");
  const [defaultPrivacy, setDefaultPrivacy] = useState("PUBLIC_TO_EVERYONE");
  const [shareToFeed, setShareToFeed] = useState(true);
  const [liveWebhookUrl, setLiveWebhookUrl] = useState("");
  const [discordChannelId, setDiscordChannelId] = useState("");
  const [discordBotToken, setDiscordBotToken] = useState("");
  const [clearDiscordToken, setClearDiscordToken] = useState(false);
  const [remoteVpsUrl, setRemoteVpsUrl] = useState("");
  const [remoteVpsToken, setRemoteVpsToken] = useState("");
  const [clearVpsToken, setClearVpsToken] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setDefaultHashtags(settings.default_hashtags || "");
      setDefaultPrivacy(settings.default_tiktok_privacy || "PUBLIC_TO_EVERYONE");
      setShareToFeed(settings.default_instagram_share_to_feed !== "false");
      setLiveWebhookUrl(settings.live_webhook_url || "");
      setDiscordChannelId(settings.discord_campaign_channel_id || "");
      setRemoteVpsUrl(settings.remote_vps_url || "");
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
        discord_campaign_channel_id: discordChannelId.trim(),
        remote_vps_url: remoteVpsUrl.trim(),
        ...(discordBotToken.trim() ? { discord_bot_token: discordBotToken.trim() } : {}),
        ...(clearDiscordToken ? { clear_discord_bot_token: true } : {}),
        ...(remoteVpsToken.trim() ? { remote_vps_token: remoteVpsToken.trim() } : {}),
        ...(clearVpsToken ? { clear_remote_vps_token: true } : {}),
      });
      setDiscordBotToken("");
      setClearDiscordToken(false);
      setRemoteVpsToken("");
      setClearVpsToken(false);
      onSettingsSaved(res.settings, {
        discordBotTokenConfigured: Boolean(res.discord_bot_token_configured),
        discordBotTokenMasked: res.discord_bot_token_masked || "",
        discordSyncReady: Boolean(res.discord_sync_ready),
        remoteVpsTokenConfigured: Boolean(res.remote_vps_token_configured),
        remoteVpsTokenMasked: res.remote_vps_token_masked || "",
        vpsPushReady: Boolean(res.vps_push_ready),
      });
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
            Atur tampilan, bawaan caption, sinkronisasi screener Discord, dan kesiapan server VPS.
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
          <h2 className="card-title">Bawaan Upload &amp; Screener</h2>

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

          <div className="field-group">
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

          <div
            style={{
              marginTop: 24,
              paddingTop: 20,
              borderTop: "1px solid var(--border-subtle)",
            }}
          >
            <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
              Sinkron Otomatis Campaign Discord Motion Clip (opsional)
            </h3>

            <div className="field-group">
              <label htmlFor="discord-channel-id-input" className="section-label">
                Channel ID Tujuan Follow di Server Pribadi
              </label>
              <input
                id="discord-channel-id-input"
                type="text"
                inputMode="numeric"
                className="input-box"
                value={discordChannelId}
                onChange={(e) => setDiscordChannelId(e.target.value)}
                placeholder="1234567890123456789"
              />
              <p className="field-hint">
                Aktifkan Developer Mode di Discord, klik Follow pada channel Announcement Motion Clip ke server pribadimu, lalu salin Channel ID tujuan.
              </p>
            </div>

            <div className="field-group" style={{ marginBottom: 20 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
                <label htmlFor="discord-bot-token-input" className="section-label" style={{ margin: 0 }}>
                  Discord Bot Token Resmi
                </label>
                {discordBotTokenConfigured && !clearDiscordToken ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ minHeight: 32, padding: "4px 10px" }}
                    onClick={() => {
                      setClearDiscordToken(true);
                      setDiscordBotToken("");
                    }}
                  >
                    Hapus Token Tersimpan
                  </button>
                ) : null}
              </div>
              <input
                id="discord-bot-token-input"
                type="password"
                className="input-box"
                value={discordBotToken}
                onChange={(e) => {
                  setDiscordBotToken(e.target.value);
                  if (clearDiscordToken) setClearDiscordToken(false);
                }}
                placeholder={
                  clearDiscordToken
                    ? "Token akan dihapus saat disimpan"
                    : discordBotTokenConfigured
                    ? `Tersimpan (${discordBotTokenMasked || "••••"}), isi jika ingin mengganti`
                    : "Masukkan Bot Token dari Discord Developer Portal"
                }
              />
              <p className="field-hint">
                Hanya gunakan Bot Token resmi (bukan user token akun pribadi). Bisa juga diatur melalui variabel lingkungan DISCORD_BOT_TOKEN di VPS.
              </p>
            </div>
          </div>

          <div
            style={{
              marginTop: 24,
              paddingTop: 20,
              borderTop: "1px solid var(--border-subtle)",
            }}
          >
            <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
              Kirim Klip Langsung ke VPS dari Laptop (opsional)
            </h3>

            <div className="field-group">
              <label htmlFor="remote-vps-url-input" className="section-label">
                URL Backend VPS
              </label>
              <input
                id="remote-vps-url-input"
                type="url"
                className="input-box"
                value={remoteVpsUrl}
                onChange={(e) => setRemoteVpsUrl(e.target.value)}
                placeholder="https://api.domainkamu.com"
              />
              <p className="field-hint">
                Digunakan oleh tombol Kirim ke VPS di halaman Upload Klip agar file video lokal di laptop langsung masuk ke VPS.
              </p>
            </div>

            <div className="field-group" style={{ marginBottom: 20 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
                <label htmlFor="remote-vps-token-input" className="section-label" style={{ margin: 0 }}>
                  Worker Token VPS
                </label>
                {remoteVpsTokenConfigured && !clearVpsToken ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ minHeight: 32, padding: "4px 10px" }}
                    onClick={() => {
                      setClearVpsToken(true);
                      setRemoteVpsToken("");
                    }}
                  >
                    Hapus Token Tersimpan
                  </button>
                ) : null}
              </div>
              <input
                id="remote-vps-token-input"
                type="password"
                className="input-box"
                value={remoteVpsToken}
                onChange={(e) => {
                  setRemoteVpsToken(e.target.value);
                  if (clearVpsToken) setClearVpsToken(false);
                }}
                placeholder={
                  clearVpsToken
                    ? "Token akan dihapus saat disimpan"
                    : remoteVpsTokenConfigured
                    ? `Tersimpan (${remoteVpsTokenMasked || "••••"}), isi jika ingin mengganti`
                    : "Samakan dengan WORKER_TOKEN di server VPS"
                }
              />
              <p className="field-hint">
                Kosongkan jika VPS tidak memakai WORKER_TOKEN atau sudah diisi lewat file .env lokal.
              </p>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
        </form>

        <section className="card">
          <h2 className="card-title">Status Lingkungan &amp; Deploy Website</h2>
          <div className="list-stack" style={{ gap: 12 }}>
            <div className="outcome-row">
              <span style={{ fontSize: "var(--text-ui)" }}>Database Sinkronisasi</span>
              <StatusIndicator
                state={supabaseConnected ? "connected" : "queued"}
                customLabel={
                  supabaseConnected
                    ? "Supabase Postgres (sinkron Laptop & VPS)"
                    : "SQLite Lokal (isi DATABASE_URL untuk Supabase)"
                }
              />
            </div>
            <div className="outcome-row">
              <span style={{ fontSize: "var(--text-ui)" }}>Kirim Klip Laptop ke VPS</span>
              <StatusIndicator
                state={vpsPushReady ? "connected" : "unchecked"}
                customLabel={
                  vpsPushReady
                    ? "Siap kirim 1 klik dari Upload Klip"
                    : "Belum diatur (isi URL Backend VPS di atas)"
                }
              />
            </div>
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
              <span style={{ fontSize: "var(--text-ui)" }}>Sinkron Discord Campaign</span>
              <StatusIndicator
                state={discordSyncReady ? "connected" : "unchecked"}
                customLabel={
                  discordSyncReady
                    ? "Siap sinkron otomatis via Bot resmi"
                    : "Belum diatur (pakai tempel brief manual)"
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
