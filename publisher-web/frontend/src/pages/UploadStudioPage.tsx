import { ChangeEvent, DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AccountProfile, api, ApiError, AppSettings, ClipItem } from "../api/client";
import { StatusIndicator } from "../components/StatusIndicator";
import { RefreshIcon, UploadIcon } from "../components/Icons";
import { auditCaption, buildAntislopDraft, cleanCaptionAntislop } from "../utils/antislopCopy";

function formatBytes(bytes: number): string {
  if (!bytes) return "0 MB";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(sec: number | null): string {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatPlatformTags(platforms: string[]): string {
  const map: Record<string, string> = {
    tiktok: "TikTok",
    instagram: "IG",
    youtube: "YT",
  };
  return platforms.map((p) => map[p.toLowerCase()] || p).join(", ");
}

interface UploadStudioPageProps {
  accounts: AccountProfile[];
  settings: AppSettings | null;
  maxUploadMb: number;
  onGoToAccounts: () => void;
  onPublished: () => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function UploadStudioPage({
  accounts,
  settings,
  maxUploadMb,
  onGoToAccounts,
  onPublished,
  onNotify,
}: UploadStudioPageProps) {
  const [sourceTab, setSourceTab] = useState<"local" | "upload">("local");
  const [uploadStatusFilter, setUploadStatusFilter] = useState<"all" | "pending" | "uploaded">("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [manualUploadChannel, setManualUploadChannel] = useState("");
  const [markingClip, setMarkingClip] = useState(false);

  const [localAvailable, setLocalAvailable] = useState(true);
  const [localClips, setLocalClips] = useState<ClipItem[]>([]);
  const [uploadedClips, setUploadedClips] = useState<ClipItem[]>([]);
  const [loadingClips, setLoadingClips] = useState(true);
  const [clipError, setClipError] = useState("");
  const [selectedClip, setSelectedClip] = useState<ClipItem | null>(null);

  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [platforms, setPlatforms] = useState<string[]>(["tiktok", "instagram"]);

  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [customPerPlatform, setCustomPerPlatform] = useState(false);
  const [tiktokCaption, setTiktokCaption] = useState("");
  const [instagramCaption, setInstagramCaption] = useState("");
  const [firstComment, setFirstComment] = useState("");

  const [scheduleMode, setScheduleMode] = useState<"now" | "later">("now");
  const [scheduledFor, setScheduledFor] = useState("");

  const [tiktokPrivacy, setTiktokPrivacy] = useState("PUBLIC_TO_EVERYONE");
  const [allowComment, setAllowComment] = useState(true);
  const [allowDuet, setAllowDuet] = useState(true);
  const [allowStitch, setAllowStitch] = useState(true);
  const [shareToFeed, setShareToFeed] = useState(true);
  const [embedCoverIntro, setEmbedCoverIntro] = useState(true);

  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (settings) {
      setTiktokPrivacy(settings.default_tiktok_privacy || "PUBLIC_TO_EVERYONE");
      setShareToFeed(settings.default_instagram_share_to_feed !== "false");
    }
  }, [settings]);

  useEffect(() => {
    if (accounts.length > 0 && selectedAccountIds.length === 0) {
      const def = accounts.find((a) => a.is_default) || accounts[0];
      setSelectedAccountIds([def.id]);
    }
  }, [accounts, selectedAccountIds.length]);

  async function loadClips() {
    setLoadingClips(true);
    setClipError("");
    try {
      const res = await api.listClips();
      setLocalAvailable(res.local_available);
      setLocalClips(res.local_clips);
      setUploadedClips(res.uploaded_clips);
      if (!res.local_available && res.local_clips.length === 0) {
        setSourceTab("upload");
      }
      const allReturned = [...res.local_clips, ...res.uploaded_clips];
      if (selectedClip) {
        const refreshed = allReturned.find((c) => c.id === selectedClip.id);
        if (refreshed) {
          setSelectedClip(refreshed);
        }
      } else {
        const firstClip = res.local_clips[0] || res.uploaded_clips[0] || null;
        if (firstClip) {
          applyClipSelection(firstClip);
        }
      }
    } catch (err) {
      setClipError(
        err instanceof ApiError
          ? err.message
          : "Daftar klip gagal dimuat. Periksa server lalu coba lagi."
      );
    } finally {
      setLoadingClips(false);
    }
  }

  useEffect(() => {
    loadClips();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyClipSelection(clip: ClipItem) {
    setSelectedClip(clip);
    setTitle(cleanCaptionAntislop(clip.title || clip.filename));
    const defaultTags = settings?.default_hashtags?.trim() || "";
    const nextCaption = clip.caption
      ? cleanCaptionAntislop(clip.caption)
      : buildAntislopDraft({
          title: clip.title || clip.filename,
          channel: clip.channel,
          defaultHashtags: defaultTags,
        });
    setCaption(nextCaption);
    setTiktokCaption(nextCaption);
    setInstagramCaption(nextCaption);
    setFormError("");
  }

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".mp4")) {
      setFormError("Format video harus .mp4 agar bisa diterima TikTok dan Instagram Reels.");
      return;
    }
    setUploadingFile(true);
    setUploadPercent(0);
    setFormError("");
    try {
      const res = await api.uploadClip(file, null, setUploadPercent, manualUploadChannel);
      const created = res.clip;
      setUploadedClips((prev) => [created, ...prev.filter((c) => c.filename !== created.filename)]);
      setSourceTab("upload");
      setChannelFilter("all");
      setUploadStatusFilter("all");
      applyClipSelection(created);
      onNotify("Video siap dikirim", "success");
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Unggahan file gagal. Periksa ukuran file lalu coba lagi."
      );
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    handleFileUpload(e.target.files?.[0]);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    handleFileUpload(e.dataTransfer.files?.[0]);
  }

  function toggleAccount(id: string) {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function togglePlatform(name: string) {
    setPlatforms((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  }

  const sourceList = useMemo(
    () => (sourceTab === "local" ? localClips : uploadedClips),
    [sourceTab, localClips, uploadedClips]
  );

  const channelCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const clip of sourceList) {
      const ch = clip.channel || clip.project_id || "Lainnya";
      map.set(ch, (map.get(ch) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [sourceList]);

  useEffect(() => {
    if (channelFilter !== "all" && !channelCounts.some(([ch]) => ch === channelFilter)) {
      setChannelFilter("all");
    }
  }, [channelFilter, channelCounts]);

  const channelScopedList = useMemo(() => {
    if (channelFilter === "all") return sourceList;
    return sourceList.filter((c) => (c.channel || c.project_id || "Lainnya") === channelFilter);
  }, [sourceList, channelFilter]);

  const statusCounts = useMemo(() => {
    let uploaded = 0;
    let pending = 0;
    for (const c of channelScopedList) {
      if (c.is_uploaded) uploaded += 1;
      else pending += 1;
    }
    return { all: channelScopedList.length, pending, uploaded };
  }, [channelScopedList]);

  const activeList = useMemo(() => {
    if (uploadStatusFilter === "uploaded") {
      return channelScopedList.filter((c) => c.is_uploaded);
    }
    if (uploadStatusFilter === "pending") {
      return channelScopedList.filter((c) => !c.is_uploaded);
    }
    return channelScopedList;
  }, [channelScopedList, uploadStatusFilter]);

  async function handleToggleManualUploaded(clip: ClipItem) {
    setMarkingClip(true);
    try {
      const nextVal = !clip.manual_uploaded;
      await api.updateClipMarker({
        clip_key: clip.id,
        manual_uploaded: nextVal,
      });
      const patchList = (list: ClipItem[]) =>
        list.map((c) =>
          c.id === clip.id
            ? {
                ...c,
                manual_uploaded: nextVal,
                is_uploaded: nextVal || c.uploaded_platforms.length > 0,
              }
            : c
        );
      setLocalClips(patchList);
      setUploadedClips(patchList);
      setSelectedClip((prev) =>
        prev && prev.id === clip.id
          ? {
              ...prev,
              manual_uploaded: nextVal,
              is_uploaded: nextVal || prev.uploaded_platforms.length > 0,
            }
          : prev
      );
      onNotify(
        nextVal ? "Klip ditandai sudah di-upload" : "Tanda sudah di-upload dibatalkan",
        "info"
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal memperbarui tanda status klip",
        "error"
      );
    } finally {
      setMarkingClip(false);
    }
  }

  const selectedAccounts = useMemo(
    () => accounts.filter((a) => selectedAccountIds.includes(a.id)),
    [accounts, selectedAccountIds]
  );

  const supportsFirstComment = selectedAccounts.some((a) => a.provider === "uploadpost");
  const mainCaptionIssues = useMemo(() => auditCaption(caption), [caption]);
  const tiktokCaptionIssues = useMemo(() => auditCaption(tiktokCaption), [tiktokCaption]);
  const instagramCaptionIssues = useMemo(() => auditCaption(instagramCaption), [instagramCaption]);

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    setFormError("");

    if (!selectedClip) {
      setFormError("Pilih salah satu klip video atau unggah file .mp4 terlebih dahulu.");
      return;
    }
    if (selectedAccountIds.length === 0) {
      setFormError("Pilih minimal satu profil akun tujuan sebelum mengirim.");
      return;
    }
    if (platforms.length === 0) {
      setFormError("Pilih minimal satu platform (TikTok, Instagram Reels, atau YouTube Shorts).");
      return;
    }
    if (scheduleMode === "later" && !scheduledFor) {
      setFormError("Tentukan tanggal dan jam tayang untuk kiriman terjadwal.");
      return;
    }

    let isoSchedule = "";
    if (scheduleMode === "later" && scheduledFor) {
      const parsed = new Date(scheduledFor);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setFormError("Waktu jadwal harus lebih lambat dari waktu saat ini.");
        return;
      }
      isoSchedule = parsed.toISOString();
    }

    setSubmitting(true);
    try {
      const res = await api.publish({
        account_ids: selectedAccountIds,
        source_type: selectedClip.source_type,
        rel_path: selectedClip.rel_path,
        cover_rel_path: selectedClip.cover_rel_path,
        embed_cover_intro: embedCoverIntro,
        platforms,
        title: title.trim(),
        caption: caption.trim(),
        tiktok_caption: customPerPlatform ? tiktokCaption.trim() : caption.trim(),
        instagram_caption: customPerPlatform ? instagramCaption.trim() : caption.trim(),
        scheduled_for: isoSchedule,
        tiktok_privacy: tiktokPrivacy,
        tiktok_allow_comment: allowComment,
        tiktok_allow_duet: allowDuet,
        tiktok_allow_stitch: allowStitch,
        instagram_share_to_feed: shareToFeed,
        first_comment: firstComment.trim(),
      });

      if (res.errors.length > 0 && res.errors.length === selectedAccountIds.length) {
        setFormError(res.errors[0].error);
        onNotify("Pengiriman gagal, cek detail di Riwayat", "error");
      } else if (res.errors.length > 0) {
        onNotify("Sebagian akun berhasil dikirim, cek detail di Riwayat", "info");
        onPublished();
      } else {
        onNotify(
          scheduleMode === "later" ? "Kiriman berhasil dijadwalkan" : "Kiriman sedang diproses ke platform",
          "success"
        );
        onPublished();
      }
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Pengiriman gagal dimulai. Periksa koneksi internet lalu coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="page-title">Upload Klip</h1>
          <p className="page-subtitle">
            Pilih klip hasil render lokal atau unggah video baru, lalu kirim langsung ke TikTok dan Instagram Reels.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm has-leading-icon"
          onClick={loadClips}
          disabled={loadingClips}
        >
          <RefreshIcon />
          <span>Muat Ulang Klip</span>
        </button>
      </header>

      {accounts.length === 0 ? (
        <section className="error-banner" role="alert">
          <div>
            <strong style={{ display: "block", marginBottom: 4 }}>
              Belum ada akun aggregator yang terhubung
            </strong>
            <span style={{ fontSize: "var(--text-ui)", color: "var(--text-secondary)" }}>
              Tambahkan API Key WoopSocial atau Upload-Post terlebih dahulu agar video bisa dikirim ke TikTok dan Instagram.
            </span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onGoToAccounts}>
            Hubungkan Akun
          </button>
        </section>
      ) : null}

      {clipError ? (
        <section className="error-banner" role="alert">
          <div>
            <strong style={{ display: "block", marginBottom: 4 }}>Daftar klip gagal dimuat</strong>
            <span style={{ fontSize: "var(--text-ui)", color: "var(--text-secondary)" }}>{clipError}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadClips}>
            Coba Lagi
          </button>
        </section>
      ) : null}

      <div className="studio-grid">
        {/* Kolom Kiri: Preview 9:16 + Pemilih Sumber Video */}
        <section className="card" aria-label="Pemilih dan pratinjau video">
          <div className="preview-frame">
            {selectedClip ? (
              <video
                key={selectedClip.video_url}
                src={selectedClip.video_url}
                poster={selectedClip.cover_url || undefined}
                controls
                playsInline
                preload="metadata"
              />
            ) : (
              <span>Pilih video untuk melihat pratinjau 9:16</span>
            )}
          </div>

          {selectedClip ? (
            <div className="clip-meta-bar">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: "var(--text-ui)" }}>{selectedClip.channel}</strong>
                <span className="mono-text">
                  {formatBytes(selectedClip.size_bytes)}
                  {selectedClip.duration_sec ? ` · ${formatDuration(selectedClip.duration_sec)}` : ""}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <StatusIndicator
                  state={
                    selectedClip.is_uploaded
                      ? "published"
                      : selectedClip.scheduled_platforms.length > 0
                      ? "scheduled"
                      : "unchecked"
                  }
                  customLabel={
                    selectedClip.uploaded_platforms.length > 0
                      ? `Sudah upload (${selectedClip.uploaded_platforms.join(", ")})`
                      : selectedClip.manual_uploaded
                      ? "Sudah upload (manual)"
                      : selectedClip.scheduled_platforms.length > 0
                      ? `Terjadwal (${selectedClip.scheduled_platforms.join(", ")})`
                      : "Belum di-upload"
                  }
                />
                {selectedClip.uploaded_platforms.length === 0 ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ minHeight: 36, padding: "6px 10px" }}
                    onClick={() => handleToggleManualUploaded(selectedClip)}
                    disabled={markingClip}
                  >
                    {selectedClip.manual_uploaded ? "Batalkan Tanda" : "Tandai Sudah Upload"}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div style={{ marginTop: 16 }}>
            <div className="segmented" role="tablist" aria-label="Sumber video">
              <button
                type="button"
                role="tab"
                aria-selected={sourceTab === "local"}
                className={`segmented-option ${sourceTab === "local" ? "is-active" : ""}`}
                onClick={() => setSourceTab("local")}
              >
                Proyek Lokal ({localClips.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sourceTab === "upload"}
                className={`segmented-option ${sourceTab === "upload" ? "is-active" : ""}`}
                onClick={() => setSourceTab("upload")}
              >
                Unggah / Worker ({uploadedClips.length})
              </button>
            </div>
          </div>

          <div className="filter-stack" aria-label="Filter kategori klip">
            <div className="segmented" role="tablist" aria-label="Filter status upload klip">
              {[
                { id: "all" as const, label: `Semua (${statusCounts.all})` },
                { id: "pending" as const, label: `Belum (${statusCounts.pending})` },
                { id: "uploaded" as const, label: `Sudah (${statusCounts.uploaded})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={uploadStatusFilter === tab.id}
                  className={`segmented-option ${uploadStatusFilter === tab.id ? "is-active" : ""}`}
                  style={{ fontSize: "var(--text-meta)", padding: "6px 8px" }}
                  onClick={() => setUploadStatusFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {channelCounts.length > 0 ? (
              <div>
                <span className="field-hint" style={{ display: "block", margin: "0 0 8px", fontWeight: 600 }}>
                  Kategori Channel
                </span>
                {channelCounts.length <= 5 ? (
                  <div className="channel-chip-group" role="group" aria-label="Filter kategori channel">
                    <button
                      type="button"
                      className={`channel-filter-btn ${channelFilter === "all" ? "is-active" : ""}`}
                      aria-pressed={channelFilter === "all"}
                      onClick={() => setChannelFilter("all")}
                    >
                      Semua ({sourceList.length})
                    </button>
                    {channelCounts.map(([ch, count]) => (
                      <button
                        key={ch}
                        type="button"
                        className={`channel-filter-btn ${channelFilter === ch ? "is-active" : ""}`}
                        aria-pressed={channelFilter === ch}
                        onClick={() => setChannelFilter(ch)}
                      >
                        {ch} ({count})
                      </button>
                    ))}
                  </div>
                ) : (
                  <select
                    aria-label="Filter kategori channel"
                    className="input-box"
                    style={{ minHeight: 44 }}
                    value={channelFilter}
                    onChange={(e) => setChannelFilter(e.target.value)}
                  >
                    <option value="all">Semua Channel ({sourceList.length})</option>
                    {channelCounts.map(([ch, count]) => (
                      <option key={ch} value={ch}>
                        {ch} ({count})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : null}
          </div>

          {sourceTab === "upload" ? (
            <div
              className={`dropzone ${dragging ? "is-dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <UploadIcon size={24} />
              <div style={{ fontSize: "var(--text-ui)", fontWeight: 600 }}>
                Tarik file .mp4 ke sini atau pilih dari perangkat
              </div>
              <div className="field-hint" style={{ marginTop: 0 }}>
                Maksimal {maxUploadMb} MB. Cocok saat diakses dari website.
              </div>
              <input
                type="text"
                className="input-box"
                style={{ minHeight: 40, marginTop: 4, fontSize: "var(--text-ui)" }}
                value={manualUploadChannel}
                onChange={(e) => setManualUploadChannel(e.target.value)}
                placeholder="Nama channel kategori (opsional)"
                aria-label="Nama channel kategori untuk video yang diunggah"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,.mp4"
                onChange={handleFileInputChange}
                style={{ display: "none" }}
                id="manual-video-input"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFile}
              >
                {uploadingFile ? `Mengunggah ${uploadPercent}%` : "Pilih File Video"}
              </button>
              {uploadingFile ? (
                <div style={{ width: "100%" }}>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${uploadPercent}%` }} />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {loadingClips ? (
            <div className="clip-list" aria-busy="true">
              <div className="skeleton-block" />
              <div className="skeleton-block" />
              <div className="skeleton-block" />
            </div>
          ) : activeList.length === 0 ? (
            <div style={{ marginTop: 16, fontSize: "var(--text-ui)", color: "var(--text-secondary)" }}>
              {sourceList.length > 0 ? (
                <div>
                  <p style={{ margin: "0 0 10px" }}>
                    {uploadStatusFilter === "uploaded"
                      ? "Belum ada klip yang sudah di-upload pada kategori ini."
                      : "Tidak ada klip yang cocok dengan filter yang dipilih."}
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setUploadStatusFilter("all");
                      setChannelFilter("all");
                    }}
                  >
                    Tampilkan Semua Klip
                  </button>
                </div>
              ) : sourceTab === "local" ? (
                localAvailable
                  ? "Belum ada klip .mp4 hasil render di folder projects/. Render klip terlebih dahulu atau pindah ke tab Unggah / Worker."
                  : "Folder projects/ lokal tidak tersedia di server website ini. Gunakan tab Unggah / Worker untuk mengirim video."
              ) : (
                "Belum ada file video yang diunggah manual atau dikirim worker laptop. Pilih file .mp4 di atas untuk mulai."
              )}
            </div>
          ) : (
            <div className="clip-list" role="listbox" aria-label="Daftar klip video">
              {activeList.map((clip) => {
                const isSelected = selectedClip?.id === clip.id;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`clip-row ${isSelected ? "is-selected" : ""}`}
                    onClick={() => applyClipSelection(clip)}
                  >
                    {clip.cover_url ? (
                      <img
                        src={clip.cover_url}
                        alt={`Cover ${clip.title}`}
                        className="clip-thumb"
                        width={40}
                        height={56}
                      />
                    ) : (
                      <div className="clip-thumb" aria-hidden="true" />
                    )}
                    <div className="clip-meta">
                      <div className="clip-title">{clip.title}</div>
                      <div className="clip-sub">
                        {clip.channel} · {formatBytes(clip.size_bytes)}
                      </div>
                      {clip.is_uploaded ? (
                        <div style={{ marginTop: 4 }}>
                          <StatusIndicator
                            state="published"
                            customLabel={
                              clip.uploaded_platforms.length > 0
                                ? `Sudah upload · ${formatPlatformTags(clip.uploaded_platforms)}`
                                : "Sudah upload"
                            }
                          />
                        </div>
                      ) : clip.scheduled_platforms.length > 0 ? (
                        <div style={{ marginTop: 4 }}>
                          <StatusIndicator
                            state="scheduled"
                            customLabel={`Terjadwal · ${formatPlatformTags(clip.scheduled_platforms)}`}
                          />
                        </div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Kolom Kanan: Formulir Pengiriman & Pengaturan Platform */}
        <form className="card" onSubmit={handlePublish} noValidate>
          <h2 className="card-title">Detail Kiriman</h2>

          {formError ? (
            <div className="error-banner" role="alert">
              <span style={{ fontSize: "var(--text-ui)" }}>{formError}</span>
            </div>
          ) : null}

          <div className="field-group">
            <span className="section-label">Profil Akun Tujuan</span>
            {accounts.length === 0 ? (
              <p className="field-hint" style={{ marginTop: 0 }}>
                Belum ada profil akun tersimpan. Tambahkan profil di menu Akun Terhubung.
              </p>
            ) : (
              <div className="choice-grid">
                {accounts.map((acc) => {
                  const selected = selectedAccountIds.includes(acc.id);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      className={`choice-card ${selected ? "is-selected" : ""}`}
                      aria-pressed={selected}
                      onClick={() => toggleAccount(acc.id)}
                    >
                      <div>
                        <span className="choice-title">{acc.name}</span>
                        <span className="choice-sub">
                          {acc.provider === "woopsocial" ? "WoopSocial" : "Upload-Post"} ·{" "}
                          {acc.connected_platforms.length > 0
                            ? acc.connected_platforms.join(", ")
                            : "belum ada platform"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            <p className="field-hint">
              Pilih 1 profil untuk upload tunggal atau pilih beberapa profil sekaligus untuk distribusi multi-akun.
            </p>
          </div>

          <div className="field-group">
            <span className="section-label">Platform Tujuan</span>
            <div className="choice-grid">
              {[
                { id: "tiktok", name: "TikTok", sub: "Video vertikal 9:16" },
                { id: "instagram", name: "Instagram Reels", sub: "Reels dan feed opsional" },
                { id: "youtube", name: "YouTube Shorts", sub: "Opsional jika terhubung" },
              ].map((item) => {
                const selected = platforms.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`choice-card ${selected ? "is-selected" : ""}`}
                    aria-pressed={selected}
                    onClick={() => togglePlatform(item.id)}
                  >
                    <div>
                      <span className="choice-title">{item.name}</span>
                      <span className="choice-sub">{item.sub}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="clip-title-input" className="section-label">
              Judul Klip (opsional)
            </label>
            <input
              id="clip-title-input"
              type="text"
              className="input-box"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Momen lucunya mobil listrik GTA 6"
            />
            <p className="field-hint">
              Dipakai sebagai judul YouTube Shorts dan label pengenal di halaman Riwayat.
            </p>
          </div>

          <label className="toggle-row">
            <div>
              <div className="section-label" style={{ marginBottom: 0 }}>
                Bedakan caption TikTok dan Instagram
              </div>
              <div className="field-hint" style={{ marginTop: 2 }}>
                Aktifkan jika ingin menulis ajakan atau hashtag berbeda di tiap platform.
              </div>
            </div>
            <span className="toggle-control">
              <input
                type="checkbox"
                role="switch"
                className="toggle-input"
                checked={customPerPlatform}
                onChange={(e) => setCustomPerPlatform(e.target.checked)}
                aria-label="Bedakan caption TikTok dan Instagram"
              />
              <span className="toggle-track" aria-hidden="true">
                <span className="toggle-thumb" />
              </span>
            </span>
          </label>

          {!customPerPlatform ? (
            <div className="field-group" style={{ marginTop: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                <label htmlFor="main-caption-input" className="section-label" style={{ marginBottom: 0 }}>
                  Caption &amp; Hashtag
                </label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ minHeight: 36, padding: "4px 10px" }}
                    onClick={() => {
                      const drafted = buildAntislopDraft({
                        title: title || selectedClip?.title || "",
                        channel: selectedClip?.channel,
                        defaultHashtags: settings?.default_hashtags,
                      });
                      setCaption(drafted);
                      onNotify("Draft caption antislop dibuat", "info");
                    }}
                  >
                    Draft Antislop
                  </button>
                  {mainCaptionIssues.length > 0 ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ minHeight: 36, padding: "4px 12px" }}
                      onClick={() => {
                        setCaption((prev) => cleanCaptionAntislop(prev));
                        onNotify("Caption dirapikan sesuai antislop", "success");
                      }}
                    >
                      Rapikan Caption
                    </button>
                  ) : null}
                </div>
              </div>
              <textarea
                id="main-caption-input"
                className="textarea-box"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Tulis kejadian spesifik di video secara natural, lalu tambahkan 4 sampai 5 hashtag relevan."
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <span className="field-hint" style={{ margin: 0 }}>
                  {caption.length} karakter · Standar antislop copywriting aktif.
                </span>
                {caption.trim() ? (
                  <StatusIndicator
                    state={mainCaptionIssues.length === 0 ? "connected" : "queued"}
                    customLabel={
                      mainCaptionIssues.length === 0
                        ? "Lolos antislop copywriting"
                        : `${mainCaptionIssues.length} catatan antislop`
                    }
                  />
                ) : null}
              </div>
              {mainCaptionIssues.length > 0 ? (
                <ul style={{ margin: "8px 0 0", paddingLeft: 18, color: "var(--status-warning)", fontSize: "var(--text-meta)" }}>
                  {mainCaptionIssues.map((issue, idx) => (
                    <li key={`${issue.rule}-${idx}`}>{issue.message}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
            <div style={{ marginTop: 12 }}>
              {platforms.includes("tiktok") ? (
                <div className="field-group">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <label htmlFor="tiktok-caption-input" className="section-label" style={{ marginBottom: 0 }}>
                      Caption Khusus TikTok
                    </label>
                    {tiktokCaptionIssues.length > 0 ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ minHeight: 36, padding: "4px 12px" }}
                        onClick={() => {
                          setTiktokCaption((prev) => cleanCaptionAntislop(prev));
                          onNotify("Caption TikTok dirapikan", "success");
                        }}
                      >
                        Rapikan
                      </button>
                    ) : null}
                  </div>
                  <textarea
                    id="tiktok-caption-input"
                    className="textarea-box"
                    value={tiktokCaption}
                    onChange={(e) => setTiktokCaption(e.target.value)}
                    placeholder="Caption dan hashtag khusus TikTok..."
                  />
                  {tiktokCaptionIssues.length > 0 ? (
                    <p className="field-hint" style={{ color: "var(--status-warning)" }}>
                      {tiktokCaptionIssues[0].message}
                    </p>
                  ) : tiktokCaption.trim() ? (
                    <div style={{ marginTop: 6 }}>
                      <StatusIndicator state="connected" customLabel="Lolos antislop copywriting" />
                    </div>
                  ) : null}
                </div>
              ) : null}
              {platforms.includes("instagram") ? (
                <div className="field-group">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <label htmlFor="ig-caption-input" className="section-label" style={{ marginBottom: 0 }}>
                      Caption Khusus Instagram Reels
                    </label>
                    {instagramCaptionIssues.length > 0 ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ minHeight: 36, padding: "4px 12px" }}
                        onClick={() => {
                          setInstagramCaption((prev) => cleanCaptionAntislop(prev));
                          onNotify("Caption Instagram dirapikan", "success");
                        }}
                      >
                        Rapikan
                      </button>
                    ) : null}
                  </div>
                  <textarea
                    id="ig-caption-input"
                    className="textarea-box"
                    value={instagramCaption}
                    onChange={(e) => setInstagramCaption(e.target.value)}
                    placeholder="Caption dan hashtag khusus Instagram Reels..."
                  />
                  {instagramCaptionIssues.length > 0 ? (
                    <p className="field-hint" style={{ color: "var(--status-warning)" }}>
                      {instagramCaptionIssues[0].message}
                    </p>
                  ) : instagramCaption.trim() ? (
                    <div style={{ marginTop: 6 }}>
                      <StatusIndicator state="connected" customLabel="Lolos antislop copywriting" />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}

          {platforms.includes("tiktok") ? (
            <div className="field-group" style={{ paddingTop: 16, borderTop: "1px solid var(--border-subtle)" }}>
              <span className="section-label">Privasi TikTok</span>
              <div className="segmented" role="radiogroup" aria-label="Privasi TikTok">
                {[
                  { value: "PUBLIC_TO_EVERYONE", label: "Publik" },
                  { value: "MUTUAL_FOLLOW_FRIENDS", label: "Teman" },
                  { value: "SELF_ONLY", label: "Pribadi" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={tiktokPrivacy === opt.value}
                    className={`segmented-option ${tiktokPrivacy === opt.value ? "is-active" : ""}`}
                    onClick={() => setTiktokPrivacy(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div style={{ marginTop: 12 }}>
                {[
                  { label: "Izinkan komentar di TikTok", value: allowComment, setter: setAllowComment },
                  { label: "Izinkan Duet", value: allowDuet, setter: setAllowDuet },
                  { label: "Izinkan Stitch", value: allowStitch, setter: setAllowStitch },
                ].map((item) => (
                  <label key={item.label} className="toggle-row" style={{ minHeight: 44 }}>
                    <span style={{ fontSize: "var(--text-ui)" }}>{item.label}</span>
                    <span className="toggle-control">
                      <input
                        type="checkbox"
                        role="switch"
                        className="toggle-input"
                        checked={item.value}
                        onChange={(e) => item.setter(e.target.checked)}
                        aria-label={item.label}
                      />
                      <span className="toggle-track" aria-hidden="true">
                        <span className="toggle-thumb" />
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          {platforms.includes("instagram") ? (
            <label className="toggle-row" style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
              <div>
                <div className="section-label" style={{ marginBottom: 0 }}>
                  Tampilkan Reels di Feed Instagram
                </div>
                <div className="field-hint" style={{ marginTop: 2 }}>
                  Berlaku pada profil Upload-Post.
                </div>
              </div>
              <span className="toggle-control">
                <input
                  type="checkbox"
                  role="switch"
                  className="toggle-input"
                  checked={shareToFeed}
                  onChange={(e) => setShareToFeed(e.target.checked)}
                  aria-label="Tampilkan Reels di Feed Instagram"
                />
                <span className="toggle-track" aria-hidden="true">
                  <span className="toggle-thumb" />
                </span>
              </span>
            </label>
          ) : null}

          {supportsFirstComment ? (
            <div className="field-group" style={{ marginTop: 12 }}>
              <label htmlFor="first-comment-input" className="section-label">
                Komentar Pertama (opsional)
              </label>
              <input
                id="first-comment-input"
                type="text"
                className="input-box"
                value={firstComment}
                onChange={(e) => setFirstComment(e.target.value)}
                placeholder="Contoh: Tonton video penuhnya di bio"
              />
            </div>
          ) : null}

          <div className="field-group" style={{ paddingTop: 16, borderTop: "1px solid var(--border-subtle)" }}>
            <span className="section-label">Cover Sampul TikTok &amp; Instagram</span>
            {selectedClip?.cover_url ? (
              <label className="toggle-row" style={{ alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  <img
                    src={selectedClip.cover_url}
                    alt={`Sampul ${selectedClip.title}`}
                    width={42}
                    height={74}
                    style={{
                      width: 42,
                      height: 74,
                      borderRadius: 6,
                      objectFit: "cover",
                      flexShrink: 0,
                      border: "1px solid var(--border-subtle)",
                    }}
                  />
                  <div>
                    <div className="section-label" style={{ marginBottom: 0 }}>
                      Sematkan cover di awal video (0,16 dtk)
                    </div>
                    <div className="field-hint" style={{ marginTop: 2 }}>
                      TikTok dan Instagram lewat WoopSocial mengambil sampul dari frame pertama video. Aktifkan agar gambar cover ini tampil di grid profil.
                    </div>
                  </div>
                </div>
                <span className="toggle-control">
                  <input
                    type="checkbox"
                    role="switch"
                    className="toggle-input"
                    checked={embedCoverIntro}
                    onChange={(e) => setEmbedCoverIntro(e.target.checked)}
                    aria-label="Sematkan cover di awal video"
                  />
                  <span className="toggle-track" aria-hidden="true">
                    <span className="toggle-thumb" />
                  </span>
                </span>
              </label>
            ) : (
              <p className="field-hint" style={{ marginTop: 0 }}>
                Klip ini tidak memiliki file cover (.cover.png), sehingga TikTok dan Instagram akan memakai frame pertama video.
              </p>
            )}
          </div>

          <div className="field-group" style={{ paddingTop: 16, borderTop: "1px solid var(--border-subtle)" }}>
            <span className="section-label">Waktu Tayang</span>
            <div className="segmented" role="radiogroup" aria-label="Waktu tayang">
              <button
                type="button"
                role="radio"
                aria-checked={scheduleMode === "now"}
                className={`segmented-option ${scheduleMode === "now" ? "is-active" : ""}`}
                onClick={() => setScheduleMode("now")}
              >
                Kirim Sekarang
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={scheduleMode === "later"}
                className={`segmented-option ${scheduleMode === "later" ? "is-active" : ""}`}
                onClick={() => setScheduleMode("later")}
              >
                Jadwalkan
              </button>
            </div>

            {scheduleMode === "later" ? (
              <div style={{ marginTop: 12 }}>
                <label htmlFor="schedule-datetime" className="section-label">
                  Tanggal dan Jam Tayang
                </label>
                <input
                  id="schedule-datetime"
                  type="datetime-local"
                  className="input-box"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                />
                <p className="field-hint">
                  Mengikuti zona waktu perangkat Anda saat ini.
                </p>
              </div>
            ) : null}
          </div>

          <div
            style={{
              marginTop: 24,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            <StatusIndicator
              state={selectedClip && selectedAccountIds.length > 0 ? "connected" : "unchecked"}
              customLabel={
                selectedClip
                  ? `${selectedAccountIds.length} profil · ${platforms.length} platform`
                  : "Belum ada video dipilih"
              }
            />
            <button
              type="submit"
              className="btn btn-primary has-leading-icon"
              disabled={submitting || !selectedClip || accounts.length === 0}
            >
              <UploadIcon filled />
              <span>
                {submitting
                  ? "Mengirim ke Aggregator..."
                  : scheduleMode === "later"
                  ? "Jadwalkan Kiriman"
                  : "Publish Sekarang"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
