import { useEffect, useMemo, useState } from "react";
import { AccountProfile, api, ApiError, PublishJob } from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { ExternalLinkIcon, RefreshIcon } from "../components/Icons";
import { StatusIndicator } from "../components/StatusIndicator";

function formatDateTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

interface HistoryPageProps {
  accounts: AccountProfile[];
  onGoToUpload: () => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function HistoryPage({ accounts, onGoToUpload, onNotify }: HistoryPageProps) {
  const [jobs, setJobs] = useState<PublishJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("");
  const [busyJobId, setBusyJobId] = useState("");
  const [cancelTarget, setCancelTarget] = useState<PublishJob | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PublishJob | null>(null);

  async function loadJobs() {
    setLoading(true);
    setError("");
    try {
      const res = await api.listJobs({
        state: stateFilter,
        account_id: accountFilter,
      });
      setJobs(res.jobs);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Riwayat kiriman gagal dimuat. Periksa server lalu coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateFilter, accountFilter]);

  async function handleRefreshJob(job: PublishJob) {
    setBusyJobId(job.id);
    try {
      const res = await api.refreshJob(job.id);
      setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)));
      onNotify("Status kiriman diperbarui", "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal memeriksa status terbaru",
        "error"
      );
    } finally {
      setBusyJobId("");
    }
  }

  async function handleRetryJob(job: PublishJob) {
    setBusyJobId(job.id);
    try {
      const res = await api.retryJob(job.id);
      setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)));
      onNotify("Pengiriman ulang dimulai", "success");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal mencoba kirim ulang",
        "error"
      );
    } finally {
      setBusyJobId("");
    }
  }

  async function confirmCancelJob() {
    if (!cancelTarget) return;
    setBusyJobId(cancelTarget.id);
    try {
      const res = await api.cancelJob(cancelTarget.id);
      if (stateFilter === "scheduled" || stateFilter === "processing") {
        setJobs((prev) => prev.filter((j) => j.id !== cancelTarget.id));
      } else {
        setJobs((prev) => prev.map((j) => (j.id === cancelTarget.id ? res.job : j)));
      }
      onNotify(
        res.already_missing
          ? "Jadwal sudah tidak aktif di server, status diubah ke Dibatalkan"
          : "Upload berhasil dibatalkan",
        "success"
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal membatalkan jadwal upload",
        "error"
      );
    } finally {
      setBusyJobId("");
      setCancelTarget(null);
    }
  }

  async function confirmDeleteJob() {
    if (!deleteTarget) return;
    setBusyJobId(deleteTarget.id);
    try {
      await api.deleteJob(deleteTarget.id);
      setJobs((prev) => prev.filter((j) => j.id !== deleteTarget.id));
      onNotify("Catatan riwayat dihapus", "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menghapus catatan",
        "error"
      );
    } finally {
      setBusyJobId("");
      setDeleteTarget(null);
    }
  }

  const summary = useMemo(() => {
    const published = jobs.filter((j) => j.overall_state === "published").length;
    const active = jobs.filter((j) =>
      ["queued", "processing", "scheduled"].includes(j.overall_state)
    ).length;
    const failed = jobs.filter((j) =>
      ["failed", "partial"].includes(j.overall_state)
    ).length;
    return { total: jobs.length, published, active, failed };
  }, [jobs]);

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="page-title">Riwayat &amp; Jadwal</h1>
          <p className="page-subtitle">
            {summary.total === 0
              ? "Pantau status pengiriman ke TikTok dan Instagram di satu daftar."
              : `${summary.published} terkirim, ${summary.active} dalam proses atau jadwal, ${summary.failed} perlu perhatian.`}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm has-leading-icon"
          onClick={loadJobs}
          disabled={loading}
        >
          <RefreshIcon />
          <span>Muat Ulang</span>
        </button>
      </header>

      <section
        style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          alignItems: "center",
          marginBottom: 20,
        }}
      >
        <div className="segmented" role="tablist" aria-label="Filter status kiriman" style={{ flex: "1 1 360px" }}>
          {[
            { id: "all", label: "Semua" },
            { id: "scheduled", label: "Terjadwal" },
            { id: "processing", label: "Diproses" },
            { id: "published", label: "Terkirim" },
            { id: "failed", label: "Gagal" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={stateFilter === tab.id}
              className={`segmented-option ${stateFilter === tab.id ? "is-active" : ""}`}
              onClick={() => setStateFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {accounts.length > 1 ? (
          <div style={{ minWidth: 220 }}>
            <label htmlFor="history-account-filter" className="section-label" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden" }}>
              Filter profil akun
            </label>
            <select
              id="history-account-filter"
              className="input-box"
              style={{ minHeight: 48 }}
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
            >
              <option value="">Semua profil akun</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </section>

      {error ? (
        <section className="error-banner" role="alert">
          <div>
            <strong style={{ display: "block", marginBottom: 4 }}>Gagal memuat riwayat</strong>
            <span style={{ fontSize: "var(--text-ui)", color: "var(--text-secondary)" }}>{error}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadJobs}>
            Coba Lagi
          </button>
        </section>
      ) : null}

      {loading ? (
        <div className="list-stack" aria-busy="true">
          <div className="skeleton-block" style={{ height: 112 }} />
          <div className="skeleton-block" style={{ height: 112 }} />
        </div>
      ) : jobs.length === 0 ? (
        <section className="empty-state">
          <h3>Belum ada kiriman tercatat</h3>
          <p>
            Setiap video yang kamu kirim atau jadwalkan ke TikTok dan Instagram Reels akan muncul di sini lengkap dengan tautan hasilnya.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoToUpload}>
            Upload Klip Pertama
          </button>
        </section>
      ) : (
        <div className="list-stack">
          {jobs.map((job) => {
            const canRetry = job.outcomes.some((o) => o.state === "failed") || job.overall_state === "failed";
            const canCancel = ["scheduled", "queued", "processing"].includes(job.overall_state);
            const busy = busyJobId === job.id;
            return (
              <article key={job.id} className="card">
                <div className="job-card-header">
                  <div className="job-card-main">
                    {job.cover_url ? (
                      <img
                        src={job.cover_url}
                        alt={`Thumbnail ${job.title || job.video_name}`}
                        className="job-thumb"
                        width={56}
                        height={96}
                        loading="lazy"
                      />
                    ) : job.video_url ? (
                      <video
                        src={`${job.video_url}#t=0.1`}
                        className="job-thumb"
                        muted
                        playsInline
                        preload="metadata"
                        aria-label={`Pratinjau ${job.title || job.video_name}`}
                      />
                    ) : (
                      <div className="job-thumb-placeholder" aria-hidden="true">
                        9:16
                      </div>
                    )}

                    <div className="job-card-info">
                      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.3 }}>
                          {job.title || job.video_name}
                        </h2>
                        <StatusIndicator state={job.overall_state} />
                      </div>
                      <p className="field-hint" style={{ marginTop: 4 }}>
                        {job.account_name} · {job.provider === "woopsocial" ? "WoopSocial" : "Upload-Post"} ·{" "}
                        <span className="mono-text">
                          {job.scheduled_for
                            ? `Jadwal ${formatDateTime(job.scheduled_for)}`
                            : formatDateTime(job.created_at)}
                        </span>
                      </p>
                      {job.video_name ? (
                        <p className="mono-text" style={{ margin: "6px 0 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {job.video_name}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="job-card-actions">
                    {job.request_id && job.overall_state !== "cancelled" ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleRefreshJob(job)}
                        disabled={busy}
                      >
                        {busy ? "Memeriksa..." : "Cek Status"}
                      </button>
                    ) : null}
                    {canCancel ? (
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setCancelTarget(job)}
                        disabled={busy}
                      >
                        Batal Upload
                      </button>
                    ) : null}
                    {canRetry ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleRetryJob(job)}
                        disabled={busy}
                      >
                        Kirim Ulang Gagal
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setDeleteTarget(job)}
                      disabled={busy}
                    >
                      Hapus
                    </button>
                  </div>
                </div>

                {job.error_message && job.outcomes.length === 0 ? (
                  <p className="field-error" style={{ marginTop: 12 }}>
                    {job.error_message}
                  </p>
                ) : null}

                <div className="outcome-list">
                  {job.outcomes.map((out) => (
                    <div key={`${job.id}-${out.platform}`} className="outcome-row">
                      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "var(--text-ui)", textTransform: "capitalize", minWidth: 96 }}>
                          {out.platform === "instagram" ? "Instagram Reels" : out.platform === "tiktok" ? "TikTok" : "YouTube Shorts"}
                        </strong>
                        <StatusIndicator state={out.state} />
                        {out.error ? (
                          <span style={{ fontSize: "var(--text-meta)", color: "var(--status-error)" }}>
                            {out.error}
                          </span>
                        ) : null}
                      </div>

                      {out.post_url ? (
                        <a
                          href={out.post_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-ghost btn-sm"
                          style={{ minHeight: 36 }}
                        >
                          <span>Buka Postingan</span>
                          <ExternalLinkIcon />
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Batalkan jadwal upload?"
        description={`Kiriman "${cancelTarget?.title || cancelTarget?.video_name || ""}" (${(cancelTarget?.platforms || []).join(", ")}) akan dibatalkan dari antrean ${cancelTarget?.provider === "woopsocial" ? "WoopSocial" : "Upload-Post"} dan tidak jadi tayang.`}
        cancelLabel="Tetap Jadwalkan"
        confirmLabel="Batalkan Upload"
        destructive
        busy={Boolean(busyJobId)}
        onCancel={() => setCancelTarget(null)}
        onConfirm={confirmCancelJob}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus catatan riwayat?"
        description={`Catatan "${deleteTarget?.title || deleteTarget?.video_name || ""}" akan dihapus dari dashboard. Postingan yang sudah tayang di TikTok atau Instagram tidak terhapus.`}
        cancelLabel="Simpan Catatan"
        confirmLabel="Hapus Riwayat"
        destructive
        busy={Boolean(busyJobId)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteJob}
      />
    </div>
  );
}
