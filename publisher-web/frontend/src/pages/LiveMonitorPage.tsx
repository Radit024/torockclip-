import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  ApiError,
  AppSettings,
  CampaignStatus,
  MonitoredChannel,
  MotionCampaign,
} from "../api/client";
import { ConfirmModal } from "../components/ConfirmModal";
import { ExternalLinkIcon, RefreshIcon } from "../components/Icons";
import { StatusIndicator } from "../components/StatusIndicator";

type ScreenerMode = "youtube" | "campaign";
type YouTubeFilter = "all" | "live" | "video";
type CampaignFilter = "all" | "active" | "joined" | "closed";

const VIDEOS_PER_PAGE = 5;

function buildPageList(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

interface YouTubeFeedItem {
  key: string;
  kind: "live" | "video";
  videoId: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  publishedAt: string;
  sortTs: number;
  isRecent24h: boolean;
  channelId: string;
  channelName: string;
  channelHandle: string;
  linkedCampaignTitle: string;
  linkedCampaignRate: string;
}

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

function formatRelativeOrShortTime(iso: string): string {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin >= 0 && diffMin < 60) {
    return diffMin <= 1 ? "Baru saja" : `${diffMin} mnt lalu`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr >= 1 && diffHr < 24) {
    return `${diffHr} jam lalu`;
  }
  return formatShortTime(iso);
}

function isYouTubeLink(url: string): boolean {
  return /(?:youtube\.com|youtu\.be|^@|^UC[A-Za-z0-9_-]{22}$)/i.test((url || "").trim());
}

function formatPlatformList(platforms: string[]): string {
  const map: Record<string, string> = {
    tiktok: "TikTok",
    instagram: "Instagram Reels",
    youtube: "YouTube Shorts",
  };
  return (platforms || []).map((p) => map[p] || p).join(", ") || "TikTok, Instagram Reels";
}

interface LiveMonitorPageProps {
  settings: AppSettings | null;
  discordSyncReady: boolean;
  onGoToSettings: () => void;
  onSettingsSaved: (next: AppSettings) => void;
  onNotify: (text: string, tone: "success" | "error" | "info") => void;
}

export function LiveMonitorPage({
  settings,
  discordSyncReady,
  onGoToSettings,
  onSettingsSaved,
  onNotify,
}: LiveMonitorPageProps) {
  const [screenerMode, setScreenerMode] = useState<ScreenerMode>("youtube");

  // --- YouTube Update Screener state ---
  const [channels, setChannels] = useState<MonitoredChannel[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [channelLoadError, setChannelLoadError] = useState("");
  const [ytFilter, setYtFilter] = useState<YouTubeFilter>("all");
  const [selectedChannelId, setSelectedChannelId] = useState<string>("");
  const [ytPage, setYtPage] = useState<number>(1);
  const feedSectionRef = useRef<HTMLElement | null>(null);
  const [channelInput, setChannelInput] = useState("");
  const [channelFormError, setChannelFormError] = useState("");
  const [addingChannel, setAddingChannel] = useState(false);
  const [scanningAll, setScanningAll] = useState(false);
  const [busyChannelId, setBusyChannelId] = useState("");
  const [queuingUrl, setQueuingUrl] = useState("");
  const [deleteChannelTarget, setDeleteChannelTarget] = useState<MonitoredChannel | null>(null);

  // --- Motion Clip Campaign Screener state ---
  const [campaigns, setCampaigns] = useState<MotionCampaign[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [campaignLoadError, setCampaignLoadError] = useState("");
  const [discordConfigured, setDiscordConfigured] = useState(discordSyncReady);
  const [campaignFilter, setCampaignFilter] = useState<CampaignFilter>("all");

  const [rawBrief, setRawBrief] = useState("");
  const [parsingBrief, setParsingBrief] = useState(false);
  const [campTitle, setCampTitle] = useState("");
  const [campPayoutRate, setCampPayoutRate] = useState("");
  const [campMinViews, setCampMinViews] = useState("");
  const [campMaxPayout, setCampMaxPayout] = useState("");
  const [campDeadline, setCampDeadline] = useState("");
  const [campPlatforms, setCampPlatforms] = useState<string[]>(["tiktok", "instagram"]);
  const [campStatus, setCampStatus] = useState<CampaignStatus>("active");
  const [campRequirements, setCampRequirements] = useState("");
  const [campSourceUrl, setCampSourceUrl] = useState("");
  const [campUrl, setCampUrl] = useState("");
  const [autoMonitorYt, setAutoMonitorYt] = useState(true);
  const [campFormError, setCampFormError] = useState("");
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [syncingDiscord, setSyncingDiscord] = useState(false);
  const [busyCampaignId, setBusyCampaignId] = useState("");
  const [deleteCampaignTarget, setDeleteCampaignTarget] = useState<MotionCampaign | null>(null);

  const intervalMinutes = settings?.monitor_interval_minutes || "5";

  useEffect(() => {
    setDiscordConfigured(discordSyncReady);
  }, [discordSyncReady]);

  async function loadChannels(silent = false) {
    if (!silent) setLoadingChannels(true);
    setChannelLoadError("");
    try {
      const res = await api.listMonitoredChannels();
      setChannels(res.channels);
    } catch (err) {
      setChannelLoadError(
        err instanceof ApiError
          ? err.message
          : "Daftar channel pantauan gagal dimuat. Periksa server lalu coba lagi."
      );
    } finally {
      if (!silent) setLoadingChannels(false);
    }
  }

  async function loadCampaigns(silent = false) {
    if (!silent) setLoadingCampaigns(true);
    setCampaignLoadError("");
    try {
      const res = await api.listCampaigns();
      setCampaigns(res.campaigns);
      setDiscordConfigured(res.discord_sync_configured);
    } catch (err) {
      setCampaignLoadError(
        err instanceof ApiError
          ? err.message
          : "Daftar campaign Motion Clip gagal dimuat. Periksa server lalu coba lagi."
      );
    } finally {
      if (!silent) setLoadingCampaigns(false);
    }
  }

  useEffect(() => {
    loadChannels();
    loadCampaigns();
    const timer = window.setInterval(() => {
      loadChannels(true);
      loadCampaigns(true);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // --- Handlers: YouTube Screener ---

  async function handleAddChannel(e: FormEvent) {
    e.preventDefault();
    setChannelFormError("");
    const trimmed = channelInput.trim();
    if (!trimmed) {
      setChannelFormError("Masukkan @handle, tautan channel YouTube, atau tautan video YouTube.");
      return;
    }

    setAddingChannel(true);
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
          : `${res.channel.name} ditambahkan ke screener YouTube`,
        "success"
      );
    } catch (err) {
      setChannelFormError(
        err instanceof ApiError
          ? err.message
          : "Channel tidak ditemukan. Periksa tautan atau @handle lalu coba lagi."
      );
    } finally {
      setAddingChannel(false);
    }
  }

  async function handleScanAll() {
    setScanningAll(true);
    try {
      const res = await api.scanAllMonitoredChannels();
      setChannels(res.channels);
      const liveCountNow = res.channels.filter((c) => c.is_live).length;
      onNotify(
        liveCountNow > 0
          ? `Pindai selesai: ${liveCountNow} channel sedang live`
          : "Pindai selesai: belum ada channel live",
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
    setBusyChannelId(ch.id);
    try {
      const res = await api.scanMonitoredChannel(ch.id);
      setChannels((prev) =>
        prev
          .map((item) => (item.id === ch.id ? res.channel : item))
          .sort((a, b) => Number(b.is_live) - Number(a.is_live) || a.name.localeCompare(b.name))
      );
      onNotify(
        res.channel.is_live ? `${ch.name} sedang LIVE` : `${ch.name} diperbarui`,
        "info"
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal mengecek status channel",
        "error"
      );
    } finally {
      setBusyChannelId("");
    }
  }

  async function handleQueueClipJob(url: string, title: string, mode: "live" | "video", campaignNote = "") {
    setQueuingUrl(url);
    try {
      await api.createClipJob({
        youtube_url: url,
        title,
        source_mode: mode,
        clip_style: "clean",
        notes: campaignNote,
      });
      onNotify("Video dikirim ke antrean klip VPS", "success");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menambahkan ke antrean klip",
        "error"
      );
    } finally {
      setQueuingUrl("");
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

  async function confirmDeleteChannel() {
    if (!deleteChannelTarget) return;
    setBusyChannelId(deleteChannelTarget.id);
    try {
      await api.deleteMonitoredChannel(deleteChannelTarget.id);
      setChannels((prev) => prev.filter((c) => c.id !== deleteChannelTarget.id));
      if (selectedChannelId === deleteChannelTarget.id) {
        setSelectedChannelId("");
      }
      loadCampaigns(true);
      onNotify(`${deleteChannelTarget.name} dihapus dari screener`, "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menghapus channel",
        "error"
      );
    } finally {
      setBusyChannelId("");
      setDeleteChannelTarget(null);
    }
  }

  // --- Handlers: Motion Clip Campaign Screener ---

  function toggleCampaignPlatform(plat: string) {
    setCampPlatforms((prev) => {
      if (prev.includes(plat)) {
        return prev.length > 1 ? prev.filter((p) => p !== plat) : prev;
      }
      return [...prev, plat];
    });
  }

  async function handleParseBrief() {
    setCampFormError("");
    const text = rawBrief.trim();
    if (!text) {
      setCampFormError("Tempel dulu teks pengumuman campaign dari Discord Motion Clip.");
      return;
    }
    setParsingBrief(true);
    try {
      const res = await api.parseCampaignBrief(text);
      const p = res.parsed;
      if (p.title) setCampTitle(p.title);
      if (p.payout_rate) setCampPayoutRate(p.payout_rate);
      if (p.min_views) setCampMinViews(p.min_views);
      if (p.max_payout || p.budget_info) {
        setCampMaxPayout([p.max_payout, p.budget_info].filter(Boolean).join(" / "));
      }
      if (p.deadline) setCampDeadline(p.deadline);
      if (p.platforms && p.platforms.length > 0) setCampPlatforms(p.platforms);
      if (p.requirements) setCampRequirements(p.requirements);
      if (p.source_url) setCampSourceUrl(p.source_url);
      if (p.campaign_url) setCampUrl(p.campaign_url);
      setCampStatus(p.status);
      onNotify("Detail campaign berhasil diekstrak", "success");
    } catch (err) {
      setCampFormError(
        err instanceof ApiError ? err.message : "Gagal mengekstrak teks campaign."
      );
    } finally {
      setParsingBrief(false);
    }
  }

  async function handleSaveCampaign(e: FormEvent) {
    e.preventDefault();
    setCampFormError("");
    if (!campTitle.trim() && !rawBrief.trim()) {
      setCampFormError("Isi nama campaign atau tempel pengumuman Discord Motion Clip.");
      return;
    }
    setSavingCampaign(true);
    try {
      const res = await api.createCampaign({
        title: campTitle.trim(),
        source_channel: "Discord Motion Clip",
        status: campStatus,
        payout_rate: campPayoutRate.trim(),
        min_views: campMinViews.trim(),
        max_payout: campMaxPayout.trim(),
        platforms: campPlatforms,
        requirements: campRequirements.trim(),
        deadline: campDeadline.trim(),
        source_url: campSourceUrl.trim(),
        campaign_url: campUrl.trim(),
        raw_brief: rawBrief.trim(),
        auto_monitor_youtube: autoMonitorYt && isYouTubeLink(campSourceUrl),
      });
      setCampaigns((prev) => [res.campaign, ...prev]);
      if (res.linked_channel) {
        setChannels((prev) => {
          const next = [
            res.linked_channel!,
            ...prev.filter((c) => c.id !== res.linked_channel!.id),
          ];
          return next.sort((a, b) => Number(b.is_live) - Number(a.is_live) || a.name.localeCompare(b.name));
        });
      }
      setRawBrief("");
      setCampTitle("");
      setCampPayoutRate("");
      setCampMinViews("");
      setCampMaxPayout("");
      setCampDeadline("");
      setCampRequirements("");
      setCampSourceUrl("");
      setCampUrl("");
      setCampStatus("active");

      if (res.link_warning) {
        onNotify(`Campaign disimpan, namun link YouTube belum terpantau: ${res.link_warning}`, "info");
      } else if (res.linked_channel) {
        onNotify(`Campaign disimpan dan ${res.linked_channel.name} masuk Screener YouTube`, "success");
      } else {
        onNotify("Campaign Motion Clip disimpan", "success");
      }
    } catch (err) {
      setCampFormError(
        err instanceof ApiError ? err.message : "Gagal menyimpan campaign."
      );
    } finally {
      setSavingCampaign(false);
    }
  }

  async function handleSyncDiscord() {
    setSyncingDiscord(true);
    try {
      const res = await api.syncDiscordCampaigns();
      setCampaigns(res.campaigns);
      onNotify(
        res.added_count > 0
          ? `Sinkron selesai: ${res.added_count} campaign baru masuk`
          : `Sinkron selesai: ${res.scanned_count} pesan dicek, belum ada campaign baru`,
        "info"
      );
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menyinkronkan channel Discord",
        "error"
      );
    } finally {
      setSyncingDiscord(false);
    }
  }

  async function handleUpdateCampaignStatus(camp: MotionCampaign, nextStatus: CampaignStatus) {
    setBusyCampaignId(camp.id);
    try {
      const res = await api.updateCampaign(camp.id, { status: nextStatus });
      setCampaigns((prev) =>
        prev.map((item) => (item.id === camp.id ? res.campaign : item))
      );
      loadChannels(true);
      const labelMap: Record<CampaignStatus, string> = {
        active: "Aktif",
        watching: "Dipantau",
        joined: "Diikuti",
        closed: "Tutup",
      };
      onNotify(`${camp.title} ditandai ${labelMap[nextStatus]}`, "success");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal memperbarui status campaign",
        "error"
      );
    } finally {
      setBusyCampaignId("");
    }
  }

  async function handleLinkCampaignToYouTube(camp: MotionCampaign) {
    setBusyCampaignId(camp.id);
    try {
      const res = await api.linkCampaignYouTube(camp.id, camp.source_url);
      setCampaigns((prev) =>
        prev.map((item) => (item.id === camp.id ? res.campaign : item))
      );
      setChannels((prev) => {
        const next = [res.channel, ...prev.filter((c) => c.id !== res.channel.id)];
        return next.sort((a, b) => Number(b.is_live) - Number(a.is_live) || a.name.localeCompare(b.name));
      });
      onNotify(`${res.channel.name} terhubung ke Screener YouTube`, "success");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menghubungkan channel YouTube",
        "error"
      );
    } finally {
      setBusyCampaignId("");
    }
  }

  async function confirmDeleteCampaign() {
    if (!deleteCampaignTarget) return;
    setBusyCampaignId(deleteCampaignTarget.id);
    try {
      await api.deleteCampaign(deleteCampaignTarget.id);
      setCampaigns((prev) => prev.filter((c) => c.id !== deleteCampaignTarget.id));
      loadChannels(true);
      onNotify(`${deleteCampaignTarget.title} dihapus`, "info");
    } catch (err) {
      onNotify(
        err instanceof ApiError ? err.message : "Gagal menghapus campaign",
        "error"
      );
    } finally {
      setBusyCampaignId("");
      setDeleteCampaignTarget(null);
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

  // --- Computed Feed, Counts & Filtered Lists ---

  const allFeedItems = useMemo<YouTubeFeedItem[]>(() => {
    const items: YouTubeFeedItem[] = [];
    const seenVideoIds = new Set<string>();
    const nowMs = Date.now();

    for (const ch of channels) {
      const linked = (ch.linked_campaigns || [])[0];
      if (ch.is_live && ch.live_url) {
        const liveVid = ch.live_video_id || ch.live_url;
        seenVideoIds.add(liveVid);
        items.push({
          key: `live:${ch.id}:${liveVid}`,
          kind: "live",
          videoId: ch.live_video_id,
          title: ch.live_title || `Siaran langsung ${ch.name}`,
          url: ch.live_url,
          thumbnailUrl: ch.live_thumbnail,
          publishedAt: ch.last_checked_at || ch.updated_at,
          sortTs: nowMs + 10_000_000,
          isRecent24h: true,
          channelId: ch.id,
          channelName: ch.name,
          channelHandle: ch.handle || ch.channel_id,
          linkedCampaignTitle: linked?.title || "",
          linkedCampaignRate: linked?.payout_rate || "",
        });
      }

      for (const vid of ch.recent_videos || []) {
        if (!vid.url || (vid.video_id && seenVideoIds.has(vid.video_id))) {
          continue;
        }
        if (vid.video_id) seenVideoIds.add(vid.video_id);
        const ts = vid.published_at ? new Date(vid.published_at).getTime() : 0;
        const safeTs = Number.isNaN(ts) ? 0 : ts;
        items.push({
          key: `vid:${ch.id}:${vid.video_id || vid.url}`,
          kind: "video",
          videoId: vid.video_id,
          title: vid.title || "Video YouTube baru",
          url: vid.url,
          thumbnailUrl: vid.thumbnail_url,
          publishedAt: vid.published_at,
          sortTs: safeTs,
          isRecent24h: safeTs > 0 && nowMs - safeTs <= 24 * 60 * 60 * 1000,
          channelId: ch.id,
          channelName: ch.name,
          channelHandle: ch.handle || ch.channel_id,
          linkedCampaignTitle: linked?.title || "",
          linkedCampaignRate: linked?.payout_rate || "",
        });
      }
    }

    return items.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "live" ? -1 : 1;
      return b.sortTs - a.sortTs;
    });
  }, [channels]);

  const channelScopedFeed = useMemo(
    () =>
      selectedChannelId
        ? allFeedItems.filter((item) => item.channelId === selectedChannelId)
        : allFeedItems,
    [allFeedItems, selectedChannelId]
  );

  const liveVideoCount = useMemo(
    () => channelScopedFeed.filter((item) => item.kind === "live").length,
    [channelScopedFeed]
  );
  const newVideoCount = useMemo(
    () => channelScopedFeed.filter((item) => item.kind === "video").length,
    [channelScopedFeed]
  );
  const liveCount = useMemo(
    () => allFeedItems.filter((item) => item.kind === "live").length,
    [allFeedItems]
  );
  const updated24hCount = useMemo(
    () => allFeedItems.filter((item) => item.isRecent24h).length,
    [allFeedItems]
  );

  const filteredFeed = useMemo(() => {
    if (ytFilter === "live") {
      return channelScopedFeed.filter((item) => item.kind === "live");
    }
    if (ytFilter === "video") {
      return channelScopedFeed.filter((item) => item.kind === "video");
    }
    return channelScopedFeed;
  }, [channelScopedFeed, ytFilter]);

  const totalYtPages = Math.max(1, Math.ceil(filteredFeed.length / VIDEOS_PER_PAGE));
  const safeYtPage = Math.min(ytPage, totalYtPages);

  useEffect(() => {
    setYtPage(1);
  }, [ytFilter, selectedChannelId]);

  useEffect(() => {
    if (ytPage > totalYtPages) {
      setYtPage(totalYtPages);
    }
  }, [ytPage, totalYtPages]);

  const paginatedFeed = useMemo(() => {
    const startIdx = (safeYtPage - 1) * VIDEOS_PER_PAGE;
    return filteredFeed.slice(startIdx, startIdx + VIDEOS_PER_PAGE);
  }, [filteredFeed, safeYtPage]);

  const ytPageItems = useMemo(
    () => buildPageList(safeYtPage, totalYtPages),
    [safeYtPage, totalYtPages]
  );

  function goToYtPage(nextPage: number) {
    const clamped = Math.max(1, Math.min(totalYtPages, nextPage));
    setYtPage(clamped);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    feedSectionRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
  }

  const selectedChannelObj = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) || null,
    [channels, selectedChannelId]
  );

  const openCampaignCount = useMemo(
    () => campaigns.filter((c) => c.status === "active" || c.status === "watching").length,
    [campaigns]
  );
  const joinedCampaignCount = useMemo(
    () => campaigns.filter((c) => c.status === "joined").length,
    [campaigns]
  );
  const closedCampaignCount = useMemo(
    () => campaigns.filter((c) => c.status === "closed").length,
    [campaigns]
  );

  const filteredCampaigns = useMemo(() => {
    if (campaignFilter === "active") {
      return campaigns.filter((c) => c.status === "active" || c.status === "watching");
    }
    if (campaignFilter === "joined") {
      return campaigns.filter((c) => c.status === "joined");
    }
    if (campaignFilter === "closed") {
      return campaigns.filter((c) => c.status === "closed");
    }
    return campaigns;
  }, [campaigns, campaignFilter]);

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="page-title">Screener Konten</h1>
          <p className="page-subtitle">
            Pantau update live dan video terbaru YouTube sekaligus saring campaign aktif dari Discord Motion Clip.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          {screenerMode === "youtube" ? (
            <>
              <StatusIndicator
                state={liveCount > 0 ? "live" : updated24hCount > 0 ? "updated" : "offline"}
                customLabel={
                  liveCount > 0
                    ? `${liveCount} channel sedang live`
                    : updated24hCount > 0
                    ? `${updated24hCount} update 24 jam terakhir`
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
            </>
          ) : (
            <>
              <StatusIndicator
                state={openCampaignCount + joinedCampaignCount > 0 ? "active" : "offline"}
                customLabel={
                  joinedCampaignCount > 0
                    ? `${joinedCampaignCount} diikuti · ${openCampaignCount} aktif`
                    : `${openCampaignCount} campaign aktif`
                }
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm has-leading-icon"
                onClick={discordConfigured ? handleSyncDiscord : onGoToSettings}
                disabled={syncingDiscord}
              >
                <RefreshIcon />
                <span>
                  {syncingDiscord
                    ? "Menyinkronkan..."
                    : discordConfigured
                    ? "Sinkron Discord"
                    : "Atur Sinkron Discord"}
                </span>
              </button>
            </>
          )}
        </div>
      </header>

      <div className="screener-switcher">
        <div className="segmented" role="tablist" aria-label="Pilih tipe screener">
          <button
            type="button"
            role="tab"
            aria-selected={screenerMode === "youtube"}
            className={`segmented-option ${screenerMode === "youtube" ? "is-active" : ""}`}
            onClick={() => setScreenerMode("youtube")}
          >
            Screener YouTube Update ({allFeedItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={screenerMode === "campaign"}
            className={`segmented-option ${screenerMode === "campaign" ? "is-active" : ""}`}
            onClick={() => setScreenerMode("campaign")}
          >
            Campaign Motion Clip ({campaigns.length})
          </button>
        </div>
      </div>

      {screenerMode === "youtube" ? (
        <div className="accounts-grid">
          <div className="list-stack">
            <form className="card" onSubmit={handleAddChannel} noValidate>
              <h2 className="card-title">Tambah Channel YouTube</h2>

              {channelFormError ? (
                <div className="error-banner" role="alert">
                  <span style={{ fontSize: "var(--text-ui)" }}>{channelFormError}</span>
                </div>
              ) : null}

              <div className="field-group">
                <label htmlFor="monitor-channel-input" className="section-label">
                  Link Channel, Video, atau Handle YouTube
                </label>
                <input
                  id="monitor-channel-input"
                  type="text"
                  className={`input-box ${channelFormError ? "has-error" : ""}`}
                  value={channelInput}
                  onChange={(e) => setChannelInput(e.target.value)}
                  placeholder="@TaraArtsGameIndonesia atau https://youtube.com/@..."
                />
                <p className="field-hint">
                  Tanpa API Key YouTube. Setiap live stream atau video baru langsung muncul di daftar sebelah kanan.
                </p>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: "100%" }}
                disabled={addingChannel}
              >
                {addingChannel ? "Mengecek Channel..." : "Tambah & Cek Status"}
              </button>

              <div
                className="field-group"
                style={{
                  marginTop: 24,
                  paddingTop: 20,
                  borderTop: "1px solid var(--border-subtle)",
                }}
              >
                <span className="section-label">Interval Pindai Otomatis VPS</span>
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
                  Interval ini dipakai bersama untuk memantau live YouTube dan sinkronisasi Bot Discord di VPS.
                </p>
              </div>
            </form>

            {channels.length > 0 ? (
              <section className="card" aria-label="Daftar channel sumber pantauan">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <h2 className="card-title" style={{ margin: 0, fontSize: 16 }}>
                    Channel Dipantau ({channels.length})
                  </h2>
                  {selectedChannelId ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ minHeight: 32, padding: "4px 8px" }}
                      onClick={() => setSelectedChannelId("")}
                    >
                      Tampilkan Semua
                    </button>
                  ) : null}
                </div>
                <div className="channel-mini-list">
                  {channels.map((ch) => {
                    const busy = busyChannelId === ch.id;
                    const active = selectedChannelId === ch.id;
                    return (
                      <div
                        key={ch.id}
                        className={`channel-mini-row ${active ? "is-selected" : ""}`}
                      >
                        <button
                          type="button"
                          className="channel-mini-btn"
                          onClick={() => setSelectedChannelId(active ? "" : ch.id)}
                          title={`Filter video dari ${ch.name}`}
                        >
                          <span
                            className="status-dot"
                            aria-hidden="true"
                            style={{
                              background: ch.is_live
                                ? "var(--status-success)"
                                : "var(--text-tertiary)",
                            }}
                          />
                          <span className="channel-mini-name">{ch.name}</span>
                        </button>
                        <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ minHeight: 32, padding: "4px 8px", fontSize: "var(--text-meta)" }}
                            disabled={busy}
                            onClick={() => handleScanOne(ch)}
                          >
                            {busy ? "..." : "Cek"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ minHeight: 32, padding: "4px 8px", fontSize: "var(--text-meta)" }}
                            disabled={busy}
                            onClick={() => setDeleteChannelTarget(ch)}
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}
          </div>

          <section ref={feedSectionRef} aria-label="Daftar live stream dan video baru YouTube">
            <div
              className="segmented"
              role="tablist"
              aria-label="Filter daftar video YouTube"
              style={{ marginBottom: 16 }}
            >
              {[
                { id: "all" as const, label: `Semua (${channelScopedFeed.length})` },
                { id: "live" as const, label: `Sedang Live (${liveVideoCount})` },
                { id: "video" as const, label: `Video Baru (${newVideoCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={ytFilter === tab.id}
                  className={`segmented-option ${ytFilter === tab.id ? "is-active" : ""}`}
                  onClick={() => setYtFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {selectedChannelObj ? (
              <div className="inline-notice" style={{ padding: "10px 16px" }}>
                <span style={{ fontSize: "var(--text-ui)" }}>
                  Menampilkan video dari <strong>{selectedChannelObj.name}</strong>
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ minHeight: 34, padding: "4px 10px" }}
                  onClick={() => setSelectedChannelId("")}
                >
                  Reset Filter
                </button>
              </div>
            ) : null}

            {channelLoadError ? (
              <div className="error-banner" role="alert">
                <span style={{ fontSize: "var(--text-ui)" }}>{channelLoadError}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => loadChannels()}
                >
                  Coba Lagi
                </button>
              </div>
            ) : null}

            {loadingChannels ? (
              <div className="list-stack" aria-busy="true">
                <div className="skeleton-block" style={{ height: 112 }} />
                <div className="skeleton-block" style={{ height: 112 }} />
                <div className="skeleton-block" style={{ height: 112 }} />
              </div>
            ) : filteredFeed.length === 0 ? (
              <div className="empty-state">
                <h3>
                  {channels.length === 0
                    ? "Belum ada video di Screener YouTube"
                    : ytFilter === "live"
                    ? "Belum ada channel yang sedang livestream"
                    : "Belum ada video baru terdeteksi"}
                </h3>
                <p>
                  {channels.length === 0
                    ? "Tambahkan channel YouTube di formulir sebelah kiri, atau hubungkan otomatis dari tab Campaign Motion Clip agar live dan video terbarunya muncul di sini."
                    : "Klik Pindai Semua untuk memeriksa livestream dan video terbaru, atau ubah filter."}
                </p>
                {channels.length > 0 && (ytFilter !== "all" || selectedChannelId) ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setYtFilter("all");
                      setSelectedChannelId("");
                    }}
                  >
                    Tampilkan Semua Video
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="list-stack">
                  {paginatedFeed.map((item) => {
                    const isLive = item.kind === "live";
                    const queuing = queuingUrl === item.url;
                    const clipCmd = isLive
                      ? `python autoclip.py download "${item.url}" --out projects/${item.videoId || "live"} --live-from-start`
                      : `python autoclip.py download "${item.url}" --out projects/${item.videoId || "video"}`;
                    return (
                      <article key={item.key} className="video-feed-row">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            width={144}
                            height={81}
                            className="video-feed-thumb"
                          />
                        ) : null}

                        <div className="video-feed-body">
                          <div className="video-feed-meta">
                            <StatusIndicator
                              state={isLive ? "live" : item.isRecent24h ? "updated" : "offline"}
                              customLabel={isLive ? "Sedang Live" : item.isRecent24h ? "Video Baru" : "VOD"}
                            />
                            <span aria-hidden="true">·</span>
                            <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                              {item.channelName}
                            </span>
                            {item.publishedAt ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="mono-text">
                                  {isLive
                                    ? `Dicek ${formatShortTime(item.publishedAt)}`
                                    : formatRelativeOrShortTime(item.publishedAt)}
                                </span>
                              </>
                            ) : null}
                          </div>

                          <h3 className="video-feed-title">{item.title}</h3>

                          {item.linkedCampaignTitle ? (
                            <div className="linked-context-line" style={{ marginTop: 0 }}>
                              <span>
                                Campaign:{" "}
                                <span className="linked-context-strong">{item.linkedCampaignTitle}</span>
                                {item.linkedCampaignRate ? ` (${item.linkedCampaignRate})` : ""}
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ minHeight: 28, padding: "2px 8px", fontSize: "var(--text-meta)" }}
                                onClick={() => setScreenerMode("campaign")}
                              >
                                Lihat Brief
                              </button>
                            </div>
                          ) : null}

                          <div className="video-feed-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ minHeight: 36, padding: "4px 12px" }}
                              disabled={queuing}
                              onClick={() =>
                                handleQueueClipJob(
                                  item.url,
                                  item.title,
                                  isLive ? "live" : "video",
                                  item.linkedCampaignTitle
                                    ? `Campaign: ${item.linkedCampaignTitle}`
                                    : ""
                                )
                              }
                            >
                              {queuing ? "Mengirim..." : "Antre Klip"}
                            </button>
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-ghost btn-sm"
                              style={{ minHeight: 36, padding: "4px 10px" }}
                            >
                              <span>{isLive ? "Buka Live" : "Buka Video"}</span>
                              <ExternalLinkIcon size={14} />
                            </a>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ minHeight: 36, padding: "4px 10px" }}
                              onClick={() =>
                                handleCopyText(
                                  item.url,
                                  isLive ? "Tautan live disalin" : "Tautan video disalin"
                                )
                              }
                            >
                              Salin Link
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ minHeight: 36, padding: "4px 10px" }}
                              onClick={() => handleCopyText(clipCmd, "Perintah autoclip disalin")}
                            >
                              Salin Perintah
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {totalYtPages > 1 ? (
                  <nav className="pagination-bar" aria-label="Navigasi halaman video YouTube">
                    <span className="pagination-summary">
                      Menampilkan {(safeYtPage - 1) * VIDEOS_PER_PAGE + 1} sampai{" "}
                      {Math.min(safeYtPage * VIDEOS_PER_PAGE, filteredFeed.length)} dari{" "}
                      {filteredFeed.length} video
                    </span>

                    <div className="pagination-controls">
                      <button
                        type="button"
                        className="pagination-btn"
                        disabled={safeYtPage <= 1}
                        onClick={() => goToYtPage(safeYtPage - 1)}
                      >
                        Sebelumnya
                      </button>

                      {ytPageItems.map((entry, idx) =>
                        entry === "ellipsis" ? (
                          <span key={`el-${idx}`} className="pagination-ellipsis" aria-hidden="true">
                            ...
                          </span>
                        ) : (
                          <button
                            key={entry}
                            type="button"
                            className={`pagination-btn ${safeYtPage === entry ? "is-active" : ""}`}
                            aria-current={safeYtPage === entry ? "page" : undefined}
                            aria-label={`Halaman ${entry}`}
                            onClick={() => goToYtPage(entry)}
                          >
                            {entry}
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        className="pagination-btn"
                        disabled={safeYtPage >= totalYtPages}
                        onClick={() => goToYtPage(safeYtPage + 1)}
                      >
                        Berikutnya
                      </button>
                    </div>
                  </nav>
                ) : null}
              </>
            )}
          </section>
        </div>
      ) : (
        <div className="accounts-grid">
          <form className="card" onSubmit={handleSaveCampaign} noValidate>
            <h2 className="card-title">Tambah Campaign Motion Clip</h2>

            {campFormError ? (
              <div className="error-banner" role="alert">
                <span style={{ fontSize: "var(--text-ui)" }}>{campFormError}</span>
              </div>
            ) : null}

            <div className="field-group">
              <label htmlFor="camp-raw-brief" className="section-label">
                Tempel Pengumuman Discord (opsional)
              </label>
              <textarea
                id="camp-raw-brief"
                className="textarea-box"
                value={rawBrief}
                onChange={(e) => setRawBrief(e.target.value)}
                placeholder="Salin pesan campaign dari Discord Motion Clip di sini lalu klik Ekstrak Otomatis..."
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <span className="field-hint" style={{ margin: 0 }}>
                  Otomatis membaca rate, min views, deadline, hashtag, dan link YouTube.
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleParseBrief}
                  disabled={parsingBrief || !rawBrief.trim()}
                >
                  {parsingBrief ? "Mengekstrak..." : "Ekstrak Otomatis"}
                </button>
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="camp-title-input" className="section-label">
                Nama Campaign / Kreator
              </label>
              <input
                id="camp-title-input"
                type="text"
                className={`input-box ${campFormError && !campTitle.trim() ? "has-error" : ""}`}
                value={campTitle}
                onChange={(e) => setCampTitle(e.target.value)}
                placeholder="Contoh: Windah Basudara Clips Batch 4"
              />
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="camp-rate-input" className="section-label">
                  Rate Payout
                </label>
                <input
                  id="camp-rate-input"
                  type="text"
                  className="input-box"
                  value={campPayoutRate}
                  onChange={(e) => setCampPayoutRate(e.target.value)}
                  placeholder="Rp 15.000 / 1K views"
                />
              </div>
              <div className="field-group">
                <label htmlFor="camp-minviews-input" className="section-label">
                  Minimal Views
                </label>
                <input
                  id="camp-minviews-input"
                  type="text"
                  className="input-box"
                  value={campMinViews}
                  onChange={(e) => setCampMinViews(e.target.value)}
                  placeholder="5.000 views"
                />
              </div>
            </div>

            <div className="field-row-2">
              <div className="field-group">
                <label htmlFor="camp-maxpayout-input" className="section-label">
                  Maks. Payout / Budget
                </label>
                <input
                  id="camp-maxpayout-input"
                  type="text"
                  className="input-box"
                  value={campMaxPayout}
                  onChange={(e) => setCampMaxPayout(e.target.value)}
                  placeholder="Cap Rp 500rb / Pool 10jt"
                />
              </div>
              <div className="field-group">
                <label htmlFor="camp-deadline-input" className="section-label">
                  Deadline (opsional)
                </label>
                <input
                  id="camp-deadline-input"
                  type="text"
                  className="input-box"
                  value={campDeadline}
                  onChange={(e) => setCampDeadline(e.target.value)}
                  placeholder="15 Des 2026"
                />
              </div>
            </div>

            <div className="field-group">
              <span className="section-label">Platform Target</span>
              <div className="segmented" role="group" aria-label="Pilih platform target campaign">
                {[
                  { id: "tiktok", label: "TikTok" },
                  { id: "instagram", label: "Reels" },
                  { id: "youtube", label: "Shorts" },
                ].map((plat) => {
                  const active = campPlatforms.includes(plat.id);
                  return (
                    <button
                      key={plat.id}
                      type="button"
                      aria-pressed={active}
                      className={`segmented-option ${active ? "is-active" : ""}`}
                      style={{ fontSize: "var(--text-meta)", padding: "6px 8px" }}
                      onClick={() => toggleCampaignPlatform(plat.id)}
                    >
                      {plat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-group">
              <span className="section-label">Status Screening</span>
              <div className="segmented" role="radiogroup" aria-label="Status screening campaign">
                {[
                  { id: "active" as const, label: "Aktif" },
                  { id: "watching" as const, label: "Dipantau" },
                  { id: "joined" as const, label: "Diikuti" },
                  { id: "closed" as const, label: "Tutup" },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    role="radio"
                    aria-checked={campStatus === st.id}
                    className={`segmented-option ${campStatus === st.id ? "is-active" : ""}`}
                    style={{ fontSize: "var(--text-meta)", padding: "6px 8px" }}
                    onClick={() => setCampStatus(st.id)}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="camp-req-input" className="section-label">
                Syarat &amp; Aturan Wajib (opsional)
              </label>
              <input
                id="camp-req-input"
                type="text"
                className="input-box"
                value={campRequirements}
                onChange={(e) => setCampRequirements(e.target.value)}
                placeholder="Min 30 dtk, tag @kreator, wajib #motionclip & watermark"
              />
            </div>

            <div className="field-group">
              <label htmlFor="camp-source-input" className="section-label">
                Tautan Channel / VOD YouTube Sumber (opsional)
              </label>
              <input
                id="camp-source-input"
                type="text"
                className="input-box"
                value={campSourceUrl}
                onChange={(e) => setCampSourceUrl(e.target.value)}
                placeholder="https://youtube.com/@NamaKreator"
              />
            </div>

            {isYouTubeLink(campSourceUrl) ? (
              <label className="toggle-row" style={{ marginBottom: 16 }}>
                <span style={{ fontSize: "var(--text-ui)" }}>
                  Otomatis pantau channel ini di Screener YouTube
                </span>
                <span className="toggle-control">
                  <input
                    type="checkbox"
                    role="switch"
                    className="toggle-input"
                    checked={autoMonitorYt}
                    onChange={(e) => setAutoMonitorYt(e.target.checked)}
                    aria-label="Otomatis pantau channel ini di Screener YouTube"
                  />
                  <span className="toggle-track" aria-hidden="true">
                    <span className="toggle-thumb" />
                  </span>
                </span>
              </label>
            ) : null}

            <div className="field-group">
              <label htmlFor="camp-url-input" className="section-label">
                Tautan Post Discord / Form Submit (opsional)
              </label>
              <input
                id="camp-url-input"
                type="url"
                className="input-box"
                value={campUrl}
                onChange={(e) => setCampUrl(e.target.value)}
                placeholder="https://discord.com/channels/... atau https://whop.com/..."
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%" }}
              disabled={savingCampaign}
            >
              {savingCampaign ? "Menyimpan..." : "Simpan Campaign"}
            </button>
          </form>

          <section aria-label="Daftar campaign Motion Clip">
            {!discordConfigured ? (
              <div className="inline-notice">
                <div style={{ minWidth: 0, flex: "1 1 240px" }}>
                  <div style={{ fontSize: "var(--text-ui)", fontWeight: 600 }}>
                    Sinkron otomatis VPS dari Discord belum aktif
                  </div>
                  <p className="field-hint" style={{ marginTop: 4 }}>
                    Kamu tetap bisa menempel brief di sebelah kiri, atau hubungkan Bot resmi server pribadimu agar pengumuman Motion Clip masuk otomatis.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onGoToSettings}
                >
                  Atur Bot Discord
                </button>
              </div>
            ) : null}

            <div
              className="segmented"
              role="tablist"
              aria-label="Filter status campaign Motion Clip"
              style={{ marginBottom: 16 }}
            >
              {[
                { id: "all" as const, label: `Semua (${campaigns.length})` },
                { id: "active" as const, label: `Aktif (${openCampaignCount})` },
                { id: "joined" as const, label: `Diikuti (${joinedCampaignCount})` },
                { id: "closed" as const, label: `Tutup (${closedCampaignCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={campaignFilter === tab.id}
                  className={`segmented-option ${campaignFilter === tab.id ? "is-active" : ""}`}
                  onClick={() => setCampaignFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {campaignLoadError ? (
              <div className="error-banner" role="alert">
                <span style={{ fontSize: "var(--text-ui)" }}>{campaignLoadError}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => loadCampaigns()}
                >
                  Coba Lagi
                </button>
              </div>
            ) : null}

            {loadingCampaigns ? (
              <div className="list-stack" aria-busy="true">
                <div className="skeleton-block" style={{ height: 160 }} />
                <div className="skeleton-block" style={{ height: 160 }} />
              </div>
            ) : filteredCampaigns.length === 0 ? (
              <div className="empty-state">
                <h3>
                  {campaigns.length === 0
                    ? "Belum ada campaign Motion Clip"
                    : "Tidak ada campaign di filter ini"}
                </h3>
                <p>
                  {campaigns.length === 0
                    ? "Tempel pengumuman campaign dari Discord Motion Clip di formulir sebelah kiri, atau aktifkan sinkronisasi Bot resmi di Pengaturan."
                    : "Pindah ke tab Semua untuk melihat daftar campaign lainnya."}
                </p>
                {campaigns.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setCampaignFilter("all")}
                  >
                    Tampilkan Semua Campaign
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="list-stack">
                {filteredCampaigns.map((camp) => {
                  const busy = busyCampaignId === camp.id;
                  const canLinkYt = !camp.linked_channel_id && isYouTubeLink(camp.source_url);
                  return (
                    <article key={camp.id} className="card">
                      <div className="job-card-header">
                        <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{camp.title}</h3>
                            <StatusIndicator state={camp.status} />
                          </div>
                          <p className="field-hint" style={{ marginTop: 4 }}>
                            {camp.source_channel}
                            {camp.updated_at ? ` · Diperbarui ${formatShortTime(camp.updated_at)}` : ""}
                          </p>
                        </div>

                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {camp.status !== "joined" && camp.status !== "closed" ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => handleUpdateCampaignStatus(camp, "joined")}
                            >
                              Ikuti Campaign
                            </button>
                          ) : null}
                          {camp.status !== "closed" ? (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => handleUpdateCampaignStatus(camp, "closed")}
                            >
                              Tandai Tutup
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => handleUpdateCampaignStatus(camp, "active")}
                            >
                              Aktifkan Lagi
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={busy}
                            onClick={() => setDeleteCampaignTarget(camp)}
                          >
                            Hapus
                          </button>
                        </div>
                      </div>

                      <div className="campaign-meta-grid">
                        <div className="campaign-meta-item">
                          <span className="campaign-meta-label">Rate Payout</span>
                          <span className="campaign-meta-value is-mono">
                            {camp.payout_rate || "Belum dicatat"}
                          </span>
                        </div>
                        <div className="campaign-meta-item">
                          <span className="campaign-meta-label">Minimal Views</span>
                          <span className="campaign-meta-value is-mono">
                            {camp.min_views || "Belum dicatat"}
                          </span>
                        </div>
                        <div className="campaign-meta-item">
                          <span className="campaign-meta-label">Maks. Payout / Budget</span>
                          <span className="campaign-meta-value is-mono">
                            {[camp.max_payout, camp.budget_info].filter(Boolean).join(" · ") || "Belum dicatat"}
                          </span>
                        </div>
                        <div className="campaign-meta-item">
                          <span className="campaign-meta-label">Deadline</span>
                          <span className="campaign-meta-value is-mono">
                            {camp.deadline || "Terbuka"}
                          </span>
                        </div>
                        <div className="campaign-meta-item">
                          <span className="campaign-meta-label">Platform Target</span>
                          <span className="campaign-meta-value">
                            {formatPlatformList(camp.platforms)}
                          </span>
                        </div>
                      </div>

                      {camp.requirements ? (
                        <div className="campaign-req-block">
                          <strong style={{ color: "var(--text-primary)" }}>Syarat &amp; aturan: </strong>
                          {camp.requirements}
                        </div>
                      ) : null}

                      <div className="campaign-footer-bar">
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          {camp.linked_channel_id ? (
                            <>
                              <StatusIndicator
                                state={camp.linked_channel_is_live ? "live" : "connected"}
                                customLabel={
                                  camp.linked_channel_is_live
                                    ? `${camp.linked_channel_name || "Channel"} sedang LIVE`
                                    : `Dipantau: ${camp.linked_channel_name || "Channel YouTube"}`
                                }
                              />
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ minHeight: 34, padding: "4px 10px" }}
                                onClick={() => {
                                  setSelectedChannelId(camp.linked_channel_id);
                                  setScreenerMode("youtube");
                                }}
                              >
                                Buka di Screener YouTube
                              </button>
                            </>
                          ) : canLinkYt ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => handleLinkCampaignToYouTube(camp)}
                            >
                              {busy ? "Menghubungkan..." : "Pantau di Screener YouTube"}
                            </button>
                          ) : (
                            <span className="field-hint" style={{ margin: 0 }}>
                              Belum terhubung ke channel YouTube
                            </span>
                          )}
                        </div>

                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {camp.source_url ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => handleCopyText(camp.source_url, "Tautan sumber disalin")}
                              >
                                Salin Sumber
                              </button>
                              <a
                                href={camp.source_url}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-ghost btn-sm"
                              >
                                <span>Sumber</span>
                                <ExternalLinkIcon size={14} />
                              </a>
                            </>
                          ) : null}
                          {camp.campaign_url ? (
                            <a
                              href={camp.campaign_url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-secondary btn-sm"
                            >
                              <span>Buka Brief / Submit</span>
                              <ExternalLinkIcon size={14} />
                            </a>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteChannelTarget)}
        title={`Hapus ${deleteChannelTarget?.name || ""} dari screener?`}
        description="Channel ini tidak akan dipindai lagi untuk status live dan update video. Kamu bisa menambahkannya kembali kapan saja."
        cancelLabel="Tetap Pantau"
        confirmLabel="Hapus Channel"
        destructive
        busy={Boolean(busyChannelId)}
        onCancel={() => setDeleteChannelTarget(null)}
        onConfirm={confirmDeleteChannel}
      />

      <ConfirmModal
        open={Boolean(deleteCampaignTarget)}
        title={`Hapus campaign ${deleteCampaignTarget?.title || ""}?`}
        description="Catatan brief dan status campaign ini akan dihapus dari daftar screener. Channel YouTube yang sudah dipantau tetap aman."
        cancelLabel="Simpan Campaign"
        confirmLabel="Hapus Campaign"
        destructive
        busy={Boolean(busyCampaignId)}
        onCancel={() => setDeleteCampaignTarget(null)}
        onConfirm={confirmDeleteCampaign}
      />
    </div>
  );
}
