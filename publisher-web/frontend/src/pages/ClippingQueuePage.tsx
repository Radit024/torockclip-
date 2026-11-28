import { FormEvent, useEffect, useMemo, useState } from "react";
import { api, ApiError, ClipJob, WorkerStatus } from "../api/client";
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
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

interface ClippingQueuePageProps {
  onGoToUpload: () => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function ClippingQueuePage({
  onGoToUpload,
  onNotify,
}: ClippingQueuePageProps) {
  const [jobs, setJobs] = useState<ClipJob[]>([]);
  const [workers, setWorkers] = useState<WorkerStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState("all");

  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [sourceMode, setSourceMode] = useState<"video" | "live">("video");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [liveMinutes, setLiveMinutes] = useState("20");
  const [targetClips, setTargetClips] = useState(4);
  const [aspectRatio, setAspectRatio] = useState<"9:16" | "16:9">("9:16");
  const [clipStyle, setClipStyle] = useState<"clean" | "meme" | "">("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [busyId, setBusyId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ClipJob | null>(null);

  async function loadQueue(silent = false) {
    if (!silent) setLoading(true);
    setLoadError("");
    try {
      const res = await api.listClipJobs();
      setJobs(res.jobs);
      setWorkers(res.workers);
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : "Daftar antrean klip gagal dimuat. Periksa koneksi lalu coba lagi."
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    loadQueue();
  }, []);

  const hasActiveJob = useMemo(
    () =>
      jobs.some((j) =>
        ["queued", "downloading", "transcribing", "rendering", "uploading"].includes(j.state)
      ),
    [jobs]
  );

  useEffect(() => {
    if (!hasActiveJob) return;
    const timer = window.setInterval(() => {
      loadQueue(true);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [hasActiveJob]);

  const onlineWorker = useMemo(() => workers.find((w) => w.online) || null, [workers]);

  const filteredJobs = useMemo(() => {
    if (filter === "all") return jobs;
    if (filter === "active") {
      return jobs.filter((j) =>
        ["downloading", "transcribing", "rendering", "uploading"].includes(j.state)
      );
    }
    return jobs.filter((j) => j.state === filter);
  }, [jobs, filter]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const trimmed = youtubeUrl.trim();
    if (!trimmed) {
      setFormError("Tempel tautan video atau live stream YouTube terlebih dahulu.");
      return;
    }
    if (!/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(trimmed)) {
      setFormError("Tautan harus berasal dari youtube.com atau youtu.be.");
      return;
    }
    if (!clipStyle) {
      setFormError("Pilih gaya edit klip terlebih dahulu: dengan meme atau tanpa meme.");
      return;
    }

    const parsedLiveSec =
      sourceMode === "live" ? Math.max(0, Math.round(Number(liveMinutes || "0") * 60)) : 0;

    setSubmitting(true);
    try {
      const res = await api.createClipJob({
        youtube_url: trimmed,
        source_mode: sourceMode,
        start_time: sourceMode === "video" ? startTime.trim() : "",
        end_time: sourceMode === "video" ? endTime.trim() : "",
        live_duration: parsedLiveSec,
        target_clips: targetClips,
        aspect_ratio: aspectRatio,
        clip_style: clipStyle,
        notes: notes.trim(),
      });
      setJobs((prev) => [res.job, ...prev]);
      setYoutubeUrl("");
      setStartTime("");
      setEndTime("");
      setNotes("");
      onNotify("Link YouTube masuk ke antrean laptop", "success");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Gagal menambahkan antrean. Periksa koneksi lalu coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetry(job: ClipJob) {
    setBusyId(job.id);
    try {
      const res = await api.retryClipJob(job.id);
      setJobs((prev) => prev.map((j) => (j.id === job.id ? res.job : j)));
      onNotify("Tugas dikembalikan ke antrean", "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal mengulang tugas",
        "error"
      );
    } finally {
      setBusyId("");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await api.deleteClipJob(deleteTarget.id);
      setJobs((prev) => prev.filter((j) => j.id !== deleteTarget.id));
      onNotify("Antrean dihapus", "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menghapus antrean",
        "error"
      );
    } finally {
      setBusyId("");
      setDeleteTarget(null);
    }
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="page-title">Antrean Klip YouTube</h1>
          <p className="page-subtitle">
            Masukkan link video atau live stream YouTube di sini. Laptop lokal Anda akan mengunduh dan memotong dengan GPU lalu mengunggah hasilnya kembali ke dashboard.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <StatusIndicator
            state={onlineWorker ? "online" : "offline"}
            customLabel={
              onlineWorker
                ? `Laptop Online (${onlineWorker.gpu_info || onlineWorker.worker_name})`
                : "Laptop Offline (tugas tetap disimpan)"
            }
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm has-leading-icon"
            onClick={() => loadQueue()}
            disabled={loading}
          >
            <RefreshIcon />
            <span>Muat Ulang</span>
          </button>
        </div>
      </header>

      <div className="accounts-grid">
        <form className="card" onSubmit={handleSubmit} noValidate>
          <h2 className="card-title">Tambah Video / Live YouTube</h2>

          {formError ? (
            <div className="error-banner" role="alert">
              <span style={{ fontSize: "var(--text-ui)" }}>{formError}</span>
            </div>
          ) : null}

          <div className="field-group">
            <span className="section-label">Mau pakai gaya edit dengan meme atau tidak?</span>
            <div className="choice-grid">
              {[
                {
                  id: "meme" as const,
                  title: "Dengan Meme & Efek",
                  sub: "Pakai Remotion (popup meme, zoom, SFX)",
                },
                {
                  id: "clean" as const,
                  title: "Tanpa Meme (Bersih)",
                  sub: "Potongan cepat & subtitle rapi saja",
                },
              ].map((opt) => {
                const selected = clipStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`choice-card ${selected ? "is-selected" : ""}`}
                    aria-pressed={selected}
                    onClick={() => setClipStyle(opt.id)}
                  >
                    <div>
                      <span className="choice-title">{opt.title}</span>
                      <span className="choice-sub">{opt.sub}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="yt-url-input" className="section-label">
              Link YouTube
            </label>
            <input
              id="yt-url-input"
              type="url"
              inputMode="url"
              className={`input-box ${formError ? "has-error" : ""}`}
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
            />
            <p className="field-hint">
              Mendukung video biasa, VOD rekaman live, maupun tautan live stream aktif.
            </p>
          </div>

          <div className="field-group">
            <span className="section-label">Jenis Sumber</span>
            <div className="segmented" role="radiogroup" aria-label="Jenis sumber YouTube">
              <button
                type="button"
                role="radio"
                aria-checked={sourceMode === "video"}
                className={`segmented-option ${sourceMode === "video" ? "is-active" : ""}`}
                onClick={() => setSourceMode("video")}
              >
                Video / VOD
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={sourceMode === "live"}
                className={`segmented-option ${sourceMode === "live" ? "is-active" : ""}`}
                onClick={() => setSourceMode("live")}
              >
                Live Stream
              </button>
            </div>
          </div>

          {sourceMode === "video" ? (
            <div className="field-group">
              <span className="section-label">Rentang Waktu (opsional)</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label htmlFor="yt-start-time" className="field-hint" style={{ display: "block", margin: "0 0 6px" }}>
                    Mulai
                  </label>
                  <input
                    id="yt-start-time"
                    type="text"
                    className="input-box"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    placeholder="00:10:00"
                  />
                </div>
                <div>
                  <label htmlFor="yt-end-time" className="field-hint" style={{ display: "block", margin: "0 0 6px" }}>
                    Sampai
                  </label>
                  <input
                    id="yt-end-time"
                    type="text"
                    className="input-box"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    placeholder="00:35:00"
                  />
                </div>
              </div>
              <p className="field-hint">
                Kosongkan untuk memproses keseluruhan video.
              </p>
            </div>
          ) : (
            <div className="field-group">
              <label htmlFor="yt-live-min" className="section-label">
                Durasi Rekam Live (menit)
              </label>
              <input
                id="yt-live-min"
                type="number"
                min={1}
                max={180}
                className="input-box"
                value={liveMinutes}
                onChange={(e) => setLiveMinutes(e.target.value)}
              />
              <p className="field-hint">
                Worker laptop akan merekam dari awal live hingga batas menit ini.
              </p>
            </div>
          )}

          <div className="field-group">
            <span className="section-label">Target Jumlah Klip</span>
            <div className="segmented" role="radiogroup" aria-label="Target jumlah klip">
              {[3, 4, 6, 8].map((count) => (
                <button
                  key={count}
                  type="button"
                  role="radio"
                  aria-checked={targetClips === count}
                  className={`segmented-option ${targetClips === count ? "is-active" : ""}`}
                  onClick={() => setTargetClips(count)}
                >
                  {count} Klip
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="section-label">Rasio Output</span>
            <div className="segmented" role="radiogroup" aria-label="Rasio video">
              {(["9:16", "16:9"] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  role="radio"
                  aria-checked={aspectRatio === ratio}
                  className={`segmented-option ${aspectRatio === ratio ? "is-active" : ""}`}
                  onClick={() => setAspectRatio(ratio)}
                >
                  {ratio === "9:16" ? "9:16 Vertikal" : "16:9 Horizontal"}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="yt-notes-input" className="section-label">
              Catatan Klip (opsional)
            </label>
            <textarea
              id="yt-notes-input"
              className="textarea-box"
              style={{ minHeight: 84 }}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Fokus momen lucu atau reaksi kaget"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Menambahkan..." : "Masukkan ke Antrean Laptop"}
          </button>
        </form>

        <section aria-label="Daftar antrean pemrosesan laptop">
          <div className="segmented" role="tablist" aria-label="Filter status antrean" style={{ marginBottom: 16 }}>
            {[
              { id: "all", label: "Semua" },
              { id: "queued", label: "Menunggu" },
              { id: "active", label: "Diproses" },
              { id: "completed", label: "Selesai" },
              { id: "failed", label: "Gagal" },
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
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadQueue()}>
                Coba Lagi
              </button>
            </div>
          ) : null}

          {loading ? (
            <div className="list-stack" aria-busy="true">
              <div className="skeleton-block" style={{ height: 120 }} />
              <div className="skeleton-block" style={{ height: 120 }} />
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="empty-state">
              <h3>Belum ada antrean YouTube</h3>
              <p>
                Tempel tautan video atau live stream YouTube di formulir sebelah kiri. Begitu laptop lokal menyala dengan skrip worker aktif, proses unduh dan render GPU berjalan otomatis.
              </p>
            </div>
          ) : (
            <div className="list-stack">
              {filteredJobs.map((job) => {
                const isRunning = ["downloading", "transcribing", "rendering", "uploading"].includes(
                  job.state
                );
                const busy = busyId === job.id;
                return (
                  <article key={job.id} className="card">
                    <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
                      {job.thumbnail_url ? (
                        <img
                          src={job.thumbnail_url}
                          alt={`Thumbnail ${job.title}`}
                          width={120}
                          height={68}
                          style={{
                            width: 120,
                            height: 68,
                            borderRadius: 8,
                            objectFit: "cover",
                            flexShrink: 0,
                            border: "1px solid var(--border-subtle)",
                          }}
                        />
                      ) : null}

                      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>
                            {job.title || job.youtube_url}
                          </h3>
                          <StatusIndicator state={job.state} />
                        </div>

                        <p className="field-hint" style={{ marginTop: 4 }}>
                          {job.source_mode === "live" ? "Live Stream" : "Video"} ·{" "}
                          {job.clip_style === "meme" ? "Dengan Meme" : "Tanpa Meme"} ·{" "}
                          {job.target_clips} klip · {job.aspect_ratio} ·{" "}
                          <span className="mono-text">{formatDateTime(job.created_at)}</span>
                        </p>

                        <p style={{ margin: "8px 0 0", fontSize: "var(--text-ui)", color: "var(--text-secondary)" }}>
                          {job.status_message}
                        </p>

                        {isRunning ? (
                          <div style={{ marginTop: 8 }}>
                            <div className="progress-track">
                              <div
                                className="progress-fill"
                                style={{ width: `${Math.max(8, job.progress_pct)}%` }}
                              />
                            </div>
                            <span className="mono-text">{job.progress_pct}%</span>
                          </div>
                        ) : null}

                        {job.error_message ? (
                          <p className="field-error" style={{ marginTop: 8 }}>
                            {job.error_message}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        flexWrap: "wrap",
                        marginTop: 16,
                        paddingTop: 12,
                        borderTop: "1px solid var(--border-subtle)",
                      }}
                    >
                      <a
                        href={job.youtube_url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-ghost btn-sm"
                      >
                        <span>Buka YouTube</span>
                        <ExternalLinkIcon />
                      </a>

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {job.state === "completed" ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={onGoToUpload}
                          >
                            Buka di Upload Klip ({job.result_clips.length})
                          </button>
                        ) : null}
                        {job.state === "failed" ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleRetry(job)}
                            disabled={busy}
                          >
                            Coba Lagi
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
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus antrean video ini?"
        description={`Antrean "${deleteTarget?.title || ""}" akan dihapus dari daftar. File klip yang sudah selesai diunggah tetap tersedia di Upload Klip.`}
        cancelLabel="Simpan Antrean"
        confirmLabel="Hapus Antrean"
        destructive
        busy={Boolean(busyId)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
