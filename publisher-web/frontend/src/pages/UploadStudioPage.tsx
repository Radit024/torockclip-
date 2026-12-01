import { ChangeEvent, DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AccountProfile, api, ApiError, AppSettings, ClipItem } from "../api/client";
import { StatusIndicator } from "../components/StatusIndicator";
import { RefreshIcon, UploadIcon } from "../components/Icons";
import {
  auditCaption,
  auditShortsTitle,
  buildAntislopDraft,
  CaptionPlatform,
  cleanCaptionAntislop,
} from "../utils/antislopCopy";
import {
  buildPrimeSlotsForDay,
  findNextRecommendedSlot,
  formatDayOffsetShort,
  formatScheduleSummary,
  getPlatformProfileLabel,
  getTargetDate,
  isWeekendDay,
  ResolvedPrimeSlot,
  resolvePlatformProfile,
} from "../utils/primetime";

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
  vpsPushReady: boolean;
  onGoToAccounts: () => void;
  onGoToSettings: () => void;
  onPublished: () => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function UploadStudioPage({
  accounts,
  settings,
  maxUploadMb,
  vpsPushReady,
  onGoToAccounts,
  onGoToSettings,
  onPublished,
  onNotify,
}: UploadStudioPageProps) {
  const [sourceTab, setSourceTab] = useState<"local" | "upload">("local");
  const [uploadStatusFilter, setUploadStatusFilter] = useState<"all" | "pending" | "uploaded">("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [manualUploadChannel, setManualUploadChannel] = useState("");
  const [markingClip, setMarkingClip] = useState(false);
  const [pushingToVps, setPushingToVps] = useState(false);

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
  const [youtubeCaption, setYoutubeCaption] = useState("");
  const [firstComment, setFirstComment] = useState("");

  const [scheduleMode, setScheduleMode] = useState<"now" | "later">("now");
  const [scheduledFor, setScheduledFor] = useState("");
  const [primeDayOffset, setPrimeDayOffset] = useState<number>(() => {
    const todaySlots = buildPrimeSlotsForDay(0, ["tiktok", "instagram"], []);
    return todaySlots.some((slot) => !slot.isPast) ? 0 : 1;
  });
  const [scheduledIsoList, setScheduledIsoList] = useState<string[]>([]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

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
          const captionsChanged =
            refreshed.caption !== selectedClip.caption ||
            refreshed.tiktok_caption !== selectedClip.tiktok_caption ||
            refreshed.instagram_caption !== selectedClip.instagram_caption ||
            refreshed.youtube_caption !== selectedClip.youtube_caption ||
            refreshed.title !== selectedClip.title;
          if (captionsChanged) {
            applyClipSelection(refreshed);
          } else {
            setSelectedClip(refreshed);
          }
        } else if (allReturned.length > 0) {
          applyClipSelection(allReturned[0]);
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

  async function loadScheduledJobs() {
    try {
      const res = await api.listJobs({ state: "scheduled" });
      const timestamps = res.jobs
        .map((job) => job.scheduled_for)
        .filter((iso): iso is string => Boolean(iso));
      setScheduledIsoList(timestamps);
    } catch {
      // Non-blocking: jadwal primetime tetap bisa dipilih meski antrean gagal dibaca.
    }
  }

  useEffect(() => {
    loadClips();
    loadScheduledJobs();
    const timer = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyClipSelection(clip: ClipItem) {
    setSelectedClip(clip);
    setTitle(cleanCaptionAntislop(clip.title || clip.filename));
    const defaultTags = settings?.default_hashtags?.trim() || "";
    const handles = clip.creator_handles || {};
    const draftFor = (plat?: CaptionPlatform) =>
      buildAntislopDraft({
        title: clip.title || clip.filename,
        channel: clip.channel,
        creatorHandle: plat ? handles[plat] : handles.tiktok || handles.instagram || handles.youtube,
        defaultHashtags: defaultTags,
        platform: plat,
      });

    const nextCaption = clip.caption
      ? cleanCaptionAntislop(clip.caption)
      : draftFor();
    const nextTiktok = clip.tiktok_caption
      ? cleanCaptionAntislop(clip.tiktok_caption, "tiktok")
      : clip.caption
      ? cleanCaptionAntislop(nextCaption, "tiktok")
      : draftFor("tiktok");
    const nextInstagram = clip.instagram_caption
      ? cleanCaptionAntislop(clip.instagram_caption, "instagram")
      : clip.caption
      ? cleanCaptionAntislop(nextCaption, "instagram")
      : draftFor("instagram");
    const nextYoutube = clip.youtube_caption
      ? cleanCaptionAntislop(clip.youtube_caption, "youtube")
      : clip.caption
      ? cleanCaptionAntislop(nextCaption, "youtube")
      : draftFor("youtube");

    const hasPlatformVariants =
      nextTiktok !== nextInstagram || nextTiktok !== nextYoutube || nextInstagram !== nextYoutube;
    setCaption(nextCaption);
    setTiktokCaption(nextTiktok);
    setInstagramCaption(nextInstagram);
    setYoutubeCaption(nextYoutube);
    setCustomPerPlatform(hasPlatformVariants);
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

  async function handlePushClipToVps(clip: ClipItem) {
    if (!vpsPushReady) {
      onNotify("Isi URL Backend VPS di menu Pengaturan terlebih dahulu", "info");
      onGoToSettings();
      return;
    }
    setPushingToVps(true);
    try {
      await api.pushClipToVps({
        source_type: clip.source_type,
        rel_path: clip.rel_path,
        cover_rel_path: clip.cover_rel_path,
        title: title.trim() || clip.title,
        caption: caption.trim() || clip.caption,
        tiktok_caption: customPerPlatform
          ? tiktokCaption.trim()
          : (clip.tiktok_caption || caption.trim()),
        instagram_caption: customPerPlatform
          ? instagramCaption.trim()
          : (clip.instagram_caption || caption.trim()),
        youtube_caption: customPerPlatform
          ? youtubeCaption.trim()
          : (clip.youtube_caption || caption.trim()),
        channel: clip.channel,
      });
      onNotify("Klip terkirim ke VPS, siap di-upload dari mana saja", "success");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal mengirim klip ke server VPS",
        "error"
      );
    } finally {
      setPushingToVps(false);
    }
  }

  const selectedAccounts = useMemo(
    () => accounts.filter((a) => selectedAccountIds.includes(a.id)),
    [accounts, selectedAccountIds]
  );

  const supportsFirstComment = selectedAccounts.some((a) => a.provider === "uploadpost");
  const singleSelectedPlatform: CaptionPlatform | undefined =
    platforms.length === 1 &&
    (platforms[0] === "tiktok" || platforms[0] === "instagram" || platforms[0] === "youtube")
      ? platforms[0]
      : undefined;
  const shortsTitleIssue = useMemo(
    () => (platforms.includes("youtube") ? auditShortsTitle(title) : null),
    [platforms, title]
  );
  const mainCaptionIssues = useMemo(
    () => auditCaption(caption, singleSelectedPlatform),
    [caption, singleSelectedPlatform]
  );
  const tiktokCaptionIssues = useMemo(() => auditCaption(tiktokCaption, "tiktok"), [tiktokCaption]);
  const instagramCaptionIssues = useMemo(
    () => auditCaption(instagramCaption, "instagram"),
    [instagramCaption]
  );
  const youtubeCaptionIssues = useMemo(() => auditCaption(youtubeCaption, "youtube"), [youtubeCaption]);

  function handleToggleCustomPerPlatform(checked: boolean) {
    setCustomPerPlatform(checked);
    if (checked) {
      if (!tiktokCaption.trim() && caption.trim()) setTiktokCaption(cleanCaptionAntislop(caption, "tiktok"));
      if (!instagramCaption.trim() && caption.trim()) setInstagramCaption(cleanCaptionAntislop(caption, "instagram"));
      if (!youtubeCaption.trim() && caption.trim()) setYoutubeCaption(cleanCaptionAntislop(caption, "youtube"));
    }
  }

  function handleDraftAntislop() {
    const handles = selectedClip?.creator_handles || {};
    const baseTitle = title || selectedClip?.title || "";
    const baseChannel = selectedClip?.channel;
    const defaultTags = settings?.default_hashtags;
    const tt = buildAntislopDraft({
      title: baseTitle,
      channel: baseChannel,
      creatorHandle: handles.tiktok,
      defaultHashtags: defaultTags,
      platform: "tiktok",
    });
    const ig = buildAntislopDraft({
      title: baseTitle,
      channel: baseChannel,
      creatorHandle: handles.instagram,
      defaultHashtags: defaultTags,
      platform: "instagram",
    });
    const yt = buildAntislopDraft({
      title: baseTitle,
      channel: baseChannel,
      creatorHandle: handles.youtube,
      defaultHashtags: defaultTags,
      platform: "youtube",
    });
    setCaption(tt);
    setTiktokCaption(tt);
    setInstagramCaption(ig);
    setYoutubeCaption(yt);
    setCustomPerPlatform(true);
    onNotify("Draft caption per platform dibuat", "info");
  }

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
        youtube_caption: customPerPlatform ? youtubeCaption.trim() : caption.trim(),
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
        loadScheduledJobs();
        onPublished();
      } else {
        onNotify(
          scheduleMode === "later" ? "Kiriman berhasil dijadwalkan" : "Kiriman sedang diproses ke platform",
          "success"
        );
        loadScheduledJobs();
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

  const nowDate = useMemo(() => new Date(nowTick), [nowTick]);
  const primeProfile = useMemo(() => resolvePlatformProfile(platforms), [platforms]);
  const primeSlots = useMemo(
    () => buildPrimeSlotsForDay(primeDayOffset, platforms, scheduledIsoList, nowDate),
    [primeDayOffset, platforms, scheduledIsoList, nowDate]
  );
  const nextRecommendedSlot = useMemo(
    () => findNextRecommendedSlot(platforms, scheduledIsoList, nowDate),
    [platforms, scheduledIsoList, nowDate]
  );
  const primeDayIsWeekend = useMemo(
    () => isWeekendDay(getTargetDate(primeDayOffset, nowDate)),
    [primeDayOffset, nowDate]
  );
  const scheduleSummaryText = useMemo(() => formatScheduleSummary(scheduledFor), [scheduledFor]);

  function handleSelectPrimeSlot(slot: ResolvedPrimeSlot) {
    setScheduleMode("later");
    setScheduledFor(slot.datetimeLocal);
    setPrimeDayOffset(slot.dayOffset);
    setFormError("");
  }

  function handleSelectNearestPrime() {
    handleSelectPrimeSlot(nextRecommendedSlot);
    onNotify(
      `Jadwal diatur ke ${formatDayOffsetShort(nextRecommendedSlot.dayOffset)}, ${nextRecommendedSlot.timeText}`,
      "info"
    );
  }

  function handleActivateScheduleMode() {
    setScheduleMode("later");
    if (!scheduledFor) {
      setScheduledFor(nextRecommendedSlot.datetimeLocal);
      setPrimeDayOffset(nextRecommendedSlot.dayOffset);
    }
  }

  const advancedSummary = useMemo(() => {
    const enabled: string[] = [];
    if (platforms.includes("tiktok")) {
      if (allowComment) enabled.push("Komentar");
      if (allowDuet) enabled.push("Duet");
      if (allowStitch) enabled.push("Stitch");
    }
    if (platforms.includes("instagram") && shareToFeed) {
      enabled.push("Feed IG");
    }
    if (supportsFirstComment && firstComment.trim()) {
      enabled.push("Komentar pertama");
    }
    return enabled.length > 0 ? `${enabled.join(", ")} aktif` : "Semua opsi nonaktif";
  }, [platforms, allowComment, allowDuet, allowStitch, shareToFeed, supportsFirstComment, firstComment]);

  return (
    <div className="page-container page-container--studio">
      <header className="page-header page-header--compact">
        <div>
          <h1 className="page-title">Upload Klip</h1>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm has-leading-icon"
          onClick={() => {
            loadClips();
            loadScheduledJobs();
          }}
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

      <div className="studio-cockpit">
        {/* Pane 1 (Kiri): Pustaka Klip & Filter */}
        <section className="card studio-pane studio-pane--library" aria-label="Pustaka klip video">
          <div className="studio-pane-header">
            <h2 className="studio-pane-title">Pustaka Klip</h2>
            <span className="mono-text">{activeList.length} klip</span>
          </div>

          <div className="segmented" role="tablist" aria-label="Sumber video">
            <button
              type="button"
              role="tab"
              aria-selected={sourceTab === "local"}
              className={`segmented-option ${sourceTab === "local" ? "is-active" : ""}`}
              style={{ fontSize: "var(--text-meta)", padding: "6px 8px", minHeight: 36 }}
              onClick={() => setSourceTab("local")}
            >
              Lokal ({localClips.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceTab === "upload"}
              className={`segmented-option ${sourceTab === "upload" ? "is-active" : ""}`}
              style={{ fontSize: "var(--text-meta)", padding: "6px 8px", minHeight: 36 }}
              onClick={() => setSourceTab("upload")}
            >
              Unggah / VPS ({uploadedClips.length})
            </button>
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
                  style={{ fontSize: "var(--text-meta)", padding: "6px 6px", minHeight: 34 }}
                  onClick={() => setUploadStatusFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {channelCounts.length > 0 ? (
              <select
                aria-label="Filter kategori channel"
                className="input-box studio-input-compact"
                style={{ fontSize: "var(--text-ui)" }}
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
            ) : null}
          </div>

          {sourceTab === "upload" ? (
            <div
              className={`dropzone ${dragging ? "is-dragging" : ""}`}
              style={{ padding: "12px", marginTop: 12 }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <div style={{ fontSize: "var(--text-ui)", fontWeight: 600 }}>
                Tarik .mp4 ke sini atau pilih file
              </div>
              <div className="field-hint" style={{ marginTop: 0 }}>
                Maks. {maxUploadMb} MB
              </div>
              <input
                type="text"
                className="input-box studio-input-compact"
                style={{ fontSize: "var(--text-ui)" }}
                value={manualUploadChannel}
                onChange={(e) => setManualUploadChannel(e.target.value)}
                placeholder="Nama channel (opsional)"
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
            <div className="studio-clip-scroll" aria-busy="true">
              <div className="skeleton-block" />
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
                  ? "Belum ada klip .mp4 hasil render di folder projects/. Render klip dulu atau pindah ke tab Unggah / VPS."
                  : "Folder projects/ lokal tidak tersedia di server website ini. Gunakan tab Unggah / VPS."
              ) : (
                "Belum ada file video di VPS atau unggahan manual. Pilih file .mp4 di atas untuk mulai."
              )}
            </div>
          ) : (
            <div className="studio-clip-scroll" role="listbox" aria-label="Daftar klip video">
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

        {/* Pane 2 (Tengah): Pratinjau 9:16, Status, Kirim ke VPS & Cover Sampul */}
        <section className="card studio-pane studio-pane--preview" aria-label="Pratinjau video dan sampul">
          <div className="studio-preview-stage">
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
              <span>Pilih video di Pustaka Klip untuk pratinjau 9:16</span>
            )}
          </div>

          {selectedClip ? (
            <div className="clip-meta-bar">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <strong style={{ fontSize: "var(--text-ui)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {selectedClip.channel}
                </strong>
                <span className="mono-text" style={{ flexShrink: 0 }}>
                  {formatBytes(selectedClip.size_bytes)}
                  {selectedClip.duration_sec ? ` · ${formatDuration(selectedClip.duration_sec)}` : ""}
                </span>
              </div>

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

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 2 }}>
                {selectedClip.source_type === "local" ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1, minHeight: 36, padding: "6px 10px" }}
                    onClick={() => handlePushClipToVps(selectedClip)}
                    disabled={pushingToVps}
                  >
                    {pushingToVps ? "Mengirim..." : "Kirim ke VPS"}
                  </button>
                ) : null}
                {selectedClip.uploaded_platforms.length === 0 ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ minHeight: 36, padding: "6px 10px" }}
                    onClick={() => handleToggleManualUploaded(selectedClip)}
                    disabled={markingClip}
                  >
                    {selectedClip.manual_uploaded ? "Batalkan Tanda" : "Tandai Upload"}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {selectedClip?.cover_url ? (
            <label className="studio-cover-strip">
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <img
                  src={selectedClip.cover_url}
                  alt={`Sampul ${selectedClip.title}`}
                  width={32}
                  height={56}
                  style={{
                    width: 32,
                    height: 56,
                    borderRadius: 6,
                    objectFit: "cover",
                    flexShrink: 0,
                    border: "1px solid var(--border-subtle)",
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "var(--text-ui)", fontWeight: 600, lineHeight: 1.3 }}>
                    Cover pembuka 0,16 dtk
                  </div>
                  <div className="field-hint" style={{ marginTop: 2 }}>
                    Tampil di grid TikTok &amp; Reels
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
          ) : selectedClip ? (
            <div className="studio-cover-strip" style={{ cursor: "default" }}>
              <span className="field-hint" style={{ margin: 0 }}>
                Tanpa file cover (.cover.png), memakai frame pertama video.
              </span>
            </div>
          ) : null}
        </section>

        {/* Pane 3 (Kanan): Detail Kiriman & Publish CTA Tetap Terlihat */}
        <form className="card studio-pane studio-pane--composer" onSubmit={handlePublish} noValidate>
          <div className="studio-pane-header">
            <h2 className="studio-pane-title">Detail Kiriman</h2>
            <span className="mono-text">
              {selectedAccountIds.length} akun · {platforms.length} platform
            </span>
          </div>

          {formError ? (
            <div className="error-banner" role="alert" style={{ marginBottom: 12, padding: 12 }}>
              <span style={{ fontSize: "var(--text-ui)" }}>{formError}</span>
            </div>
          ) : null}

          <div className="studio-form-scroll">
            <div className="studio-form-row">
              <div className="field-group">
                <span className="section-label">Profil Akun Tujuan</span>
                {accounts.length === 0 ? (
                  <p className="field-hint" style={{ marginTop: 0 }}>
                    Tambahkan profil di menu Akun Terhubung.
                  </p>
                ) : (
                  <div className="studio-account-grid">
                    {accounts.map((acc) => {
                      const selected = selectedAccountIds.includes(acc.id);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          className={`studio-account-btn ${selected ? "is-selected" : ""}`}
                          aria-pressed={selected}
                          onClick={() => toggleAccount(acc.id)}
                        >
                          <div style={{ minWidth: 0 }}>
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
              </div>

              <div className="field-group">
                <span className="section-label">Platform Tujuan</span>
                <div className="studio-platform-grid">
                  {[
                    { id: "tiktok", name: "TikTok" },
                    { id: "instagram", name: "IG Reels" },
                    { id: "youtube", name: "Shorts" },
                  ].map((item) => {
                    const selected = platforms.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`studio-platform-btn ${selected ? "is-selected" : ""}`}
                        aria-pressed={selected}
                        onClick={() => togglePlatform(item.id)}
                      >
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="field-group">
              <div className="studio-caption-bar" style={{ marginBottom: 6 }}>
                <label htmlFor="clip-title-input" className="section-label" style={{ marginBottom: 0 }}>
                  Judul Klip (opsional)
                </label>
                {platforms.includes("youtube") && title.trim() ? (
                  <span
                    className="mono-text"
                    style={{
                      color: shortsTitleIssue ? "var(--status-warning)" : "var(--text-secondary)",
                    }}
                  >
                    {title.trim().length}/58 kar
                  </span>
                ) : null}
              </div>
              <input
                id="clip-title-input"
                type="text"
                className="input-box studio-input-compact"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul YouTube Shorts (40-58 kar) dan label di Riwayat"
              />
              {shortsTitleIssue ? (
                <p className="field-hint" style={{ color: "var(--status-warning)" }}>
                  {shortsTitleIssue.message}
                </p>
              ) : null}
            </div>

            {!customPerPlatform ? (
              <div className="field-group">
                <div className="studio-caption-bar">
                  <label htmlFor="main-caption-input" className="section-label" style={{ marginBottom: 0 }}>
                    Caption &amp; Hashtag
                  </label>
                  <div className="studio-caption-actions">
                    <label className="studio-inline-check">
                      <input
                        type="checkbox"
                        checked={customPerPlatform}
                        onChange={(e) => handleToggleCustomPerPlatform(e.target.checked)}
                      />
                      <span>Pisah per platform</span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ minHeight: 32, padding: "4px 10px" }}
                      onClick={handleDraftAntislop}
                    >
                      Draft Antislop
                    </button>
                    {mainCaptionIssues.length > 0 ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ minHeight: 32, padding: "4px 10px" }}
                        onClick={() => {
                          setCaption((prev) => cleanCaptionAntislop(prev, singleSelectedPlatform));
                          onNotify("Caption dirapikan sesuai antislop", "success");
                        }}
                      >
                        Rapikan
                      </button>
                    ) : null}
                  </div>
                </div>
                <textarea
                  id="main-caption-input"
                  className="textarea-box studio-textarea"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Tulis kejadian spesifik di video secara natural, lalu tambahkan 4 sampai 5 hashtag relevan."
                />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                  <span className="field-hint" style={{ margin: 0 }}>
                    {caption.length} karakter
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
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18, color: "var(--status-warning)", fontSize: "var(--text-meta)" }}>
                    {mainCaptionIssues.map((issue, idx) => (
                      <li key={`${issue.rule}-${idx}`}>{issue.message}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : (
              <div className="field-group">
                <div className="studio-caption-bar">
                  <span className="section-label" style={{ marginBottom: 0 }}>
                    Caption Khusus per Platform
                  </span>
                  <div className="studio-caption-actions">
                    <label className="studio-inline-check">
                      <input
                        type="checkbox"
                        checked={customPerPlatform}
                        onChange={(e) => handleToggleCustomPerPlatform(e.target.checked)}
                      />
                      <span>Pisah per platform</span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ minHeight: 32, padding: "4px 10px" }}
                      onClick={handleDraftAntislop}
                    >
                      Draft Antislop
                    </button>
                  </div>
                </div>
                <div className="studio-form-row">
                  {platforms.includes("tiktok") ? (
                    <div className="field-group">
                      <div className="studio-caption-bar" style={{ marginBottom: 6 }}>
                        <label htmlFor="tiktok-caption-input" className="field-hint" style={{ margin: 0, fontWeight: 600, color: "var(--text-primary)" }}>
                          TikTok
                        </label>
                        {tiktokCaptionIssues.length > 0 ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ minHeight: 28, padding: "2px 8px", fontSize: "var(--text-meta)" }}
                            onClick={() => {
                              setTiktokCaption((prev) => cleanCaptionAntislop(prev, "tiktok"));
                              onNotify("Caption TikTok dirapikan", "success");
                            }}
                          >
                            Rapikan
                          </button>
                        ) : null}
                      </div>
                      <textarea
                        id="tiktok-caption-input"
                        className="textarea-box studio-textarea"
                        value={tiktokCaption}
                        onChange={(e) => setTiktokCaption(e.target.value)}
                        placeholder="Caption khusus TikTok..."
                      />
                      {tiktokCaptionIssues.length > 0 ? (
                        <p className="field-hint" style={{ color: "var(--status-warning)" }}>
                          {tiktokCaptionIssues[0].message}
                        </p>
                      ) : tiktokCaption.trim() ? (
                        <div style={{ marginTop: 6 }}>
                          <StatusIndicator state="connected" customLabel="Lolos antislop" />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {platforms.includes("instagram") ? (
                    <div className="field-group">
                      <div className="studio-caption-bar" style={{ marginBottom: 6 }}>
                        <label htmlFor="ig-caption-input" className="field-hint" style={{ margin: 0, fontWeight: 600, color: "var(--text-primary)" }}>
                          Instagram Reels
                        </label>
                        {instagramCaptionIssues.length > 0 ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ minHeight: 28, padding: "2px 8px", fontSize: "var(--text-meta)" }}
                            onClick={() => {
                              setInstagramCaption((prev) => cleanCaptionAntislop(prev, "instagram"));
                              onNotify("Caption Instagram dirapikan", "success");
                            }}
                          >
                            Rapikan
                          </button>
                        ) : null}
                      </div>
                      <textarea
                        id="ig-caption-input"
                        className="textarea-box studio-textarea"
                        value={instagramCaption}
                        onChange={(e) => setInstagramCaption(e.target.value)}
                        placeholder="Caption khusus Instagram Reels..."
                      />
                      {instagramCaptionIssues.length > 0 ? (
                        <p className="field-hint" style={{ color: "var(--status-warning)" }}>
                          {instagramCaptionIssues[0].message}
                        </p>
                      ) : instagramCaption.trim() ? (
                        <div style={{ marginTop: 6 }}>
                          <StatusIndicator state="connected" customLabel="Lolos antislop" />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {platforms.includes("youtube") ? (
                    <div className="field-group" style={{ gridColumn: "1 / -1" }}>
                      <div className="studio-caption-bar" style={{ marginBottom: 6 }}>
                        <label htmlFor="yt-caption-input" className="field-hint" style={{ margin: 0, fontWeight: 600, color: "var(--text-primary)" }}>
                          YouTube Shorts
                        </label>
                        {youtubeCaptionIssues.length > 0 ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ minHeight: 28, padding: "2px 8px", fontSize: "var(--text-meta)" }}
                            onClick={() => {
                              setYoutubeCaption((prev) => cleanCaptionAntislop(prev, "youtube"));
                              onNotify("Caption YouTube Shorts dirapikan", "success");
                            }}
                          >
                            Rapikan
                          </button>
                        ) : null}
                      </div>
                      <textarea
                        id="yt-caption-input"
                        className="textarea-box studio-textarea"
                        value={youtubeCaption}
                        onChange={(e) => setYoutubeCaption(e.target.value)}
                        placeholder="Deskripsi khusus YouTube Shorts..."
                      />
                      {youtubeCaptionIssues.length > 0 ? (
                        <p className="field-hint" style={{ color: "var(--status-warning)" }}>
                          {youtubeCaptionIssues[0].message}
                        </p>
                      ) : youtubeCaption.trim() ? (
                        <div style={{ marginTop: 6 }}>
                          <StatusIndicator state="connected" customLabel="Lolos antislop" />
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            )}

            <div className="studio-form-row">
              <div className="field-group">
                <span className="section-label">Waktu Tayang</span>
                <div className="segmented" role="radiogroup" aria-label="Waktu tayang">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={scheduleMode === "now"}
                    className={`segmented-option ${scheduleMode === "now" ? "is-active" : ""}`}
                    style={{ minHeight: 36, padding: "6px 10px" }}
                    onClick={() => setScheduleMode("now")}
                  >
                    Sekarang
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={scheduleMode === "later"}
                    className={`segmented-option ${scheduleMode === "later" ? "is-active" : ""}`}
                    style={{ minHeight: 36, padding: "6px 10px" }}
                    onClick={handleActivateScheduleMode}
                  >
                    Jadwalkan
                  </button>
                </div>
                {scheduleMode === "later" ? (
                  <div style={{ marginTop: 8 }}>
                    <input
                      id="schedule-datetime"
                      type="datetime-local"
                      aria-label="Tanggal dan jam tayang"
                      className="input-box studio-input-compact"
                      value={scheduledFor}
                      onChange={(e) => setScheduledFor(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>

              {platforms.includes("tiktok") ? (
                <div className="field-group">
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
                        style={{ minHeight: 36, padding: "6px 8px" }}
                        onClick={() => setTiktokPrivacy(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="field-group primetime-group">
              <div className="primetime-header">
                <div className="primetime-title-wrap">
                  <span className="section-label" style={{ marginBottom: 0 }}>
                    Slot Primetime
                  </span>
                  <span className="field-hint" style={{ margin: 0 }}>
                    {primeDayIsWeekend ? "Akhir Pekan" : "Hari Kerja"} · {getPlatformProfileLabel(primeProfile)} · 10 slot/hari
                  </span>
                </div>
                <div className="primetime-controls">
                  <div className="segmented primetime-day-segmented" role="radiogroup" aria-label="Pilih hari jadwal primetime">
                    {[
                      { offset: 0, label: "Hari ini" },
                      { offset: 1, label: "Besok" },
                      { offset: 2, label: "Lusa" },
                    ].map((day) => (
                      <button
                        key={day.offset}
                        type="button"
                        role="radio"
                        aria-checked={primeDayOffset === day.offset}
                        className={`segmented-option primetime-day-option ${
                          primeDayOffset === day.offset ? "is-active" : ""
                        }`}
                        onClick={() => setPrimeDayOffset(day.offset)}
                      >
                        {day.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm primetime-nearest-btn"
                    onClick={handleSelectNearestPrime}
                    title={`Pilih slot kosong terdekat: ${formatDayOffsetShort(nextRecommendedSlot.dayOffset)}, ${nextRecommendedSlot.timeText}`}
                  >
                    Terdekat · {nextRecommendedSlot.timeText}
                  </button>
                </div>
              </div>

              <div className="primetime-grid" role="group" aria-label="Pilihan jam primetime">
                {primeSlots.map((slot) => {
                  const isSelected =
                    scheduleMode === "later" && scheduledFor === slot.datetimeLocal;
                  const isRecommended =
                    !slot.isPast &&
                    slot.datetimeLocal === nextRecommendedSlot.datetimeLocal;
                  const subText = slot.isPast
                    ? "Lewat"
                    : slot.scheduledCount > 0
                    ? `${slot.label} · ${slot.scheduledCount} antre`
                    : isRecommended
                    ? `${slot.label} · Terdekat`
                    : slot.label;

                  return (
                    <button
                      key={`${slot.dayOffset}-${slot.id}`}
                      type="button"
                      aria-pressed={isSelected}
                      disabled={slot.isPast}
                      className={`primetime-slot-btn ${isSelected ? "is-selected" : ""} ${
                        isRecommended ? "is-recommended" : ""
                      }`}
                      onClick={() => handleSelectPrimeSlot(slot)}
                    >
                      <span className="primetime-slot-top">
                        <span className="primetime-slot-time">{slot.timeText}</span>
                        {isRecommended ? (
                          <span className="primetime-next-dot" aria-hidden="true" />
                        ) : null}
                      </span>
                      <span className="primetime-slot-sub">{subText}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <details className="studio-advanced-details">
              <summary className="studio-advanced-summary">
                <span>Opsi Lanjutan Platform</span>
                <span className="field-hint" style={{ margin: 0 }}>{advancedSummary}</span>
              </summary>
              <div className="studio-advanced-body">
                {platforms.includes("tiktok") ? (
                  <>
                    {[
                      { label: "Izinkan komentar TikTok", value: allowComment, setter: setAllowComment },
                      { label: "Izinkan Duet", value: allowDuet, setter: setAllowDuet },
                      { label: "Izinkan Stitch", value: allowStitch, setter: setAllowStitch },
                    ].map((item) => (
                      <label key={item.label} className="toggle-row" style={{ minHeight: 40, padding: "4px 0" }}>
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
                  </>
                ) : null}

                {platforms.includes("instagram") ? (
                  <label className="toggle-row" style={{ minHeight: 40, padding: "4px 0" }}>
                    <span style={{ fontSize: "var(--text-ui)" }}>Tampilkan Reels di Feed IG</span>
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
                  <div className="field-group" style={{ gridColumn: "1 / -1", marginTop: 4 }}>
                    <label htmlFor="first-comment-input" className="section-label">
                      Komentar Pertama (opsional)
                    </label>
                    <input
                      id="first-comment-input"
                      type="text"
                      className="input-box studio-input-compact"
                      value={firstComment}
                      onChange={(e) => setFirstComment(e.target.value)}
                      placeholder="Contoh: Tonton video penuhnya di bio"
                    />
                  </div>
                ) : null}
              </div>
            </details>
          </div>

          <div className="studio-form-footer">
            <StatusIndicator
              state={selectedClip && selectedAccountIds.length > 0 ? "connected" : "unchecked"}
              customLabel={
                selectedClip
                  ? scheduleMode === "later" && scheduleSummaryText
                    ? `Jadwal · ${scheduleSummaryText}`
                    : `${selectedAccountIds.length} profil · ${platforms.length} platform siap`
                  : "Pilih klip di sebelah kiri"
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
