import { FormEvent, useEffect, useMemo, useState } from "react";
import { api, ApiError, AppSettings, MonitoredChannel } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { ExternalLinkIcon, RefreshIcon } from "../components/Icons";
import { StatusIndicator } from "../components/StatusIndicator";

function formatShortTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

interface LiveMonitorPageProps {
  settings: AppSettings | null;
  onSettingsSaved: (next: AppSettings) => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function LiveMonitorPage({
  settings,
  onSettingsSaved,
  onNotify,
}: LiveMonitorPageProps) {
  const [channels, setChannels] = useState<MonitoredChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<"all" | "live" | "offline">("all");

  const [channelInput, setChannelInput] = useState("");
  const [formError, setFormError] = useState("");
  const [adding, setAdding] = useState(false);

  const [scanningAll, setScanningAll] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<MonitoredChannel | null>(null);

  const intervalMinutes = settings?.monitor_interval_minutes || "5";

  async function loadChannels(silent = false) {
    if (!silent) setLoading(true);
    setLoadError("");
    try {
      const res = await api.listMonitoredChannels();
      setChannels(res.channels);
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : "Daftar channel pantauan gagal dimuat. Periksa server lalu coba lagi."
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    loadChannels();
    const timer = window.setInterval(() => loadChannels(true), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  async function handleAddChannel(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const trimmed = channelInput.trim();
    if (!trimmed) {
      setFormError("Masukkan @handle, tautan channel YouTube, atau Channel ID (UC...).");
      return;
    }

    setAdding(true);
    try {
      const res = await api.addMonitoredChannel(trimmed);
      setChannels((prev) => {
        const next = [res.channel, ...prev.filter((c) => c.id !== res.channel.id)];
        return next.sort((a, b) => Number(b.is_live) - Number(a.is_live) || a.name.localeCompare(b.name));
      });
      setChannelInput("");
      onNotify(
        res.channel.is_live
          ? `${res.channel.name} ditambahkan dan sedang LIVE`
          : `${res.channel.name} ditambahkan ke pantauan`,
        "success"
      );
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Channel tidak dapat ditemukan. Periksa tautan atau @handle lalu coba lagi."
      );
    } finally {
      setAdding(false);
    }
  }

  async function handleScanAll() {
    setScanningAll(true);
    try {
      const res = await api.scanAllMonitoredChannels();
      setChannels(res.channels);
      const liveCount = res.channels.filter((c) => c.is_live).length;
      onNotify(
        liveCount > 0 ? `Pindai selesai: ${liveCount} channel sedang live` : "Pindai selesai: belum ada yang live",
        "info"
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal memindai status channel",
        "error"
      );
    } finally {
      setScanningAll(false);
    }
  }

  async function handleScanOne(ch: MonitoredChannel) {
    setBusyId(ch.id);
    try {
      const res = await api.scanMonitoredChannel(ch.id);
      setChannels((prev) =>
        prev
          .map((item) => (item.id === ch.id ? res.channel : item))
          .sort((a, b) => Number(b.is_live) - Number(a.is_live) || a.name.localeCompare(b.name))
      );
      onNotify(
        res.channel.is_live ? `${ch.name} sedang LIVE` : `${ch.name} saat ini offline`,
        "info"
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal mengecek status channel",
        "error"
      );
    } finally {
      setBusyId("");
    }
  }

  async function handleIntervalChange(nextVal: string) {
    try {
      const res = await api.saveSettings({ monitor_interval_minutes: nextVal });
      onSettingsSaved(res.settings);
      onNotify(
        nextVal === "0" ? "Pindai otomatis dimatikan" : `Pindai otomatis tiap ${nextVal} menit`,
        "info"
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menyimpan interval pindai",
        "error"
      );
    }
  }

  async function handleCopyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(label, "success");
    } catch {
      onNotify("Gagal menyalin ke clipboard", "error");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await api.deleteMonitoredChannel(deleteTarget.id);
      setChannels((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      onNotify(`${deleteTarget.name} dihapus dari pantauan`, "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menghapus channel",
        "error"
      );
    } finally {
      setBusyId("");
      setDeleteTarget(null);
    }
  }

  const liveCount = useMemo(() => channels.filter((c) => c.is_live).length, [channels]);
  const offlineCount = channels.length - liveCount;

  const filtered = useMemo(() => {
    if (filter === "live") return channels.filter((c) => c.is_live);
    if (filter === "offline") return channels.filter((c) => !c.is_live);
    return channels;
  }, [channels, filter]);

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="page-title">Monitor Live YouTube</h1>
          <p className="page-subtitle">
            Pantau channel YouTube pilihan secara otomatis untuk tahu kapan mereka mulai live dan lihat VOD terbaru mereka.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <StatusIndicator
            state={liveCount > 0 ? "live" : "offline"}
            customLabel={
              liveCount > 0
                ? `${liveCount} channel sedang live`
                : intervalMinutes === "0"
                ? "Pindai manual"
                : `Pindai otomatis tiap ${intervalMinutes} mnt`
            }
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm has-leading-icon"
            onClick={handleScanAll}
            disabled={scanningAll || channels.length === 0}
          >
            <RefreshIcon />
            <span>{scanningAll ? "Memindai..." : "Pindai Semua"}</span>
          </button>
        </div>
      </header>

      <div className="accounts-grid">
        <form className="card" onSubmit={handleAddChannel} noValidate>
          <h2 className="card-title">Tambah Channel Pantauan</h2>

          {formError ? (
            <div className="error-banner" role="alert">
              <span style={{ fontSize: "var(--text-ui)" }}>{formError}</span>
            </div>
          ) : null}

          <div className="field-group">
            <label htmlFor="monitor-channel-input" className="section-label">
              Link atau Handle Channel YouTube
            </label>
            <input
              id="monitor-channel-input"
              type="text"
              className={`input-box ${formError ? "has-error" : ""}`}
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              placeholder="@TaraArtsGameIndonesia atau https://youtube.com/@..."
            />
            <p className="field-hint">
              Tanpa API Key YouTube. Sistem langsung membaca status live dan feed video terbaru channel.
            </p>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={adding}>
            {adding ? "Mengecek Channel..." : "Tambah & Cek Status"}
          </button>

          <div className="field-group" style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid var(--border-subtle)" }}>
            <span className="section-label">Interval Pindai Otomatis</span>
            <div className="segmented" role="radiogroup" aria-label="Interval pindai otomatis">
              {[
                { value: "5", label: "5 mnt" },
                { value: "10", label: "10 mnt" },
                { value: "15", label: "15 mnt" },
                { value: "0", label: "Manual" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={intervalMinutes === opt.value}
                  className={`segmented-option ${intervalMinutes === opt.value ? "is-active" : ""}`}
                  style={{ fontSize: "var(--text-meta)", padding: "6px 8px" }}
                  onClick={() => handleIntervalChange(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="field-hint">
              Atur notifikasi Discord Webhook di menu Pengaturan agar langsung diberi kabar saat channel mulai live.
            </p>
          </div>
        </form>

        <section aria-label="Daftar channel YouTube yang dipantau">
          <div className="segmented" role="tablist" aria-label="Filter status live channel" style={{ marginBottom: 16 }}>
            {[
              { id: "all" as const, label: `Semua (${channels.length})` },
              { id: "live" as const, label: `Sedang Live (${liveCount})` },
              { id: "offline" as const, label: `Offline (${offlineCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                className={`segmented-option ${filter === tab.id ? "is-active" : ""}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loadError ? (
            <div className="error-banner" role="alert">
              <span style={{ fontSize: "var(--text-ui)" }}>{loadError}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadChannels()}>
                Coba Lagi
              </button>
            </div>
          ) : null}

          {loading ? (
            <div className="list-stack" aria-busy="true">
              <div className="skeleton-block" style={{ height: 140 }} />
              <div className="skeleton-block" style={{ height: 140 }} />
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <h3>
                {channels.length === 0
                  ? "Belum ada channel dipantau"
                  : filter === "live"
                  ? "Belum ada channel yang sedang live"
                  : "Tidak ada channel di kategori ini"}
              </h3>
              <p>
                {channels.length === 0
                  ? "Masukkan @handle atau link channel YouTube di formulir sebelah kiri untuk memantau status live stream dan VOD terbaru mereka."
                  : "Klik Pindai Semua untuk memeriksa status terbaru, atau tampilkan semua channel."}
              </p>
              {channels.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setFilter("all")}
                >
                  Tampilkan Semua Channel
                </button>
              ) : null}
            </div>
          ) : (
            <div className="list-stack">
              {filtered.map((ch) => {
                const busy = busyId === ch.id;
                const clipCmd = ch.live_url
                  ? `python autoclip.py download "${ch.live_url}" --out projects/${ch.live_video_id || "live"} --live-from-start`
                  : "";
                return (
                  <article key={ch.id} className="card">
                    <div className="job-card-header">
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{ch.name}</h3>
                          <StatusIndicator state={ch.is_live ? "live" : "offline"} />
                        </div>
                        <p className="field-hint" style={{ marginTop: 4 }}>
                          {ch.handle || ch.channel_id}
                          {ch.last_checked_at ? ` · Dicek ${formatShortTime(ch.last_checked_at)}` : ""}
                        </p>
                      </div>

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleScanOne(ch)}
                          disabled={busy}
                        >
                          {busy ? "Mengecek..." : "Cek Status"}
                        </button>
                        <a
                          href={ch.channel_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-ghost btn-sm"
                        >
                          <span>Channel</span>
                          <ExternalLinkIcon />
                        </a>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setDeleteTarget(ch)}
                          disabled={busy}
                        >
                          Hapus
                        </button>
                      </div>
                    </div>

                    {ch.last_error ? (
                      <p className="field-error" style={{ marginTop: 10 }}>
                        {ch.last_error}
                      </p>
                    ) : null}

                    {ch.is_live && ch.live_url ? (
                      <div
                        style={{
                          marginTop: 16,
                          paddingTop: 16,
                          borderTop: "1px solid var(--border-subtle)",
                          display: "flex",
                          gap: 16,
                          alignItems: "flex-start",
                          flexWrap: "wrap",
                        }}
                      >
                        {ch.live_thumbnail ? (
                          <img
                            src={ch.live_thumbnail}
                            alt={`Live ${ch.live_title}`}
                            width={144}
                            height={81}
                            style={{
                              width: 144,
                              height: 81,
                              borderRadius: 8,
                              objectFit: "cover",
                              flexShrink: 0,
                              border: "1px solid var(--border-subtle)",
                            }}
                          />
                        ) : null}
                        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                          <div style={{ fontSize: "var(--text-ui)", fontWeight: 700, lineHeight: 1.35 }}>
                            {ch.live_title || "Siaran langsung aktif"}
                          </div>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                            <a
                              href={ch.live_url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-secondary btn-sm"
                            >
                              <span>Buka Live</span>
                              <ExternalLinkIcon />
                            </a>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleCopyText(ch.live_url, "Tautan live disalin")}
                            >
                              Salin Link
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleCopyText(clipCmd, "Perintah autoclip disalin")}
                            >
                              Salin Perintah Clip
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {ch.recent_videos.length > 0 ? (
                      <div className="outcome-list">
                        <span className="field-hint" style={{ margin: 0, fontWeight: 600 }}>
                          Video / VOD Terbaru
                        </span>
                        {ch.recent_videos.slice(0, 3).map((vid) => (
                          <div key={vid.video_id} className="outcome-row" style={{ padding: "4px 0" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: "1 1 220px" }}>
                              <img
                                src={vid.thumbnail_url}
                                alt=""
                                width={64}
                                height={36}
                                style={{
                                  width: 64,
                                  height: 36,
                                  borderRadius: 4,
                                  objectFit: "cover",
                                  flexShrink: 0,
                                }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: "var(--text-ui)",
                                    fontWeight: 600,
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {vid.title}
                                </div>
                                <div className="mono-text">{formatShortTime(vid.published_at)}</div>
                              </div>
                            </div>
                            <div style={{ display: "flex", gap: 4 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ minHeight: 36, padding: "4px 10px" }}
                                onClick={() => handleCopyText(vid.url, "Tautan video disalin")}
                              >
                                Salin Link
                              </button>
                              <a
                                href={vid.url}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-ghost btn-sm"
                                style={{ minHeight: 36, padding: "4px 10px" }}
                              >
                                <span>Buka</span>
                                <ExternalLinkIcon size={14} />
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Hapus ${deleteTarget?.name || ""} dari pantauan?`}
        description="Channel ini tidak akan dipindai lagi untuk status live stream. Anda bisa menambahkannya kembali kapan saja."
        cancelLabel="Tetap Pantau"
        confirmLabel="Hapus Channel"
        destructive
        busy={Boolean(busyId)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
