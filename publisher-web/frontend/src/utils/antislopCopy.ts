export type CaptionPlatform = "tiktok" | "instagram" | "youtube";

export interface CopyIssue {
  rule: string;
  message: string;
}

const AI_BUZZWORDS = [
  "unlock",
  "elevate",
  "empower",
  "delve",
  "showcase",
  "game-changer",
  "game changer",
  "next-level",
  "next level",
  "seamless",
  "cutting-edge",
  "revolutionary",
  "revolusioner",
  "tak tertandingi",
  "di era digital",
  "di zaman serba cepat",
];

const AI_TROPES = [
  "honestly?",
  "let's be honest",
  "real talk",
  "here's the thing",
  "let's dive in",
  "without further ado",
  "read that again",
  "let that sink in",
  "the takeaway is simple",
  "tanpa basa-basi lagi",
  "simak selengkapnya",
  "baca lagi kalimat tadi",
];

const KEEP_UPPER = new Set([
  "GTA",
  "GTAVI",
  "FPS",
  "NPC",
  "GPU",
  "CPU",
  "PC",
  "PS5",
  "POV",
  "GG",
  "AFK",
  "MVP",
  "HP",
  "ID",
  "IG",
  "YT",
  "TKP",
  "RTX",
  "DLSS",
]);

const FORBIDDEN_PLATFORM_TAGS: Record<CaptionPlatform, Set<string>> = {
  tiktok: new Set(["#reels", "#igreels", "#instagramreels", "#reelsgaming", "#shorts", "#youtubeshorts"]),
  instagram: new Set(["#tiktok", "#tiktokindonesia", "#tiktokgaming", "#fyp", "#fypage", "#shorts", "#youtubeshorts"]),
  youtube: new Set(["#tiktok", "#tiktokindonesia", "#tiktokgaming", "#fyp", "#fypage", "#reels", "#igreels", "#instagramreels", "#reelsgaming"]),
};

const PLATFORM_FALLBACK_TAGS: Record<CaptionPlatform | "default", string[]> = {
  tiktok: ["#gamingindonesia", "#klipgaming", "#tiktokgaming"],
  instagram: ["#gamingindonesia", "#klipgaming", "#reelsgaming"],
  youtube: ["#gamingindonesia", "#klipgaming", "#shorts"],
  default: ["#gamingindonesia", "#klipgaming", "#klip"],
};

const ALLCAPS_RUN_RE = /\b([A-Z]{3,}(?:\s+[A-Z]{3,}){2,})\b/g;
const NEG_PARALLEL_RE =
  /\b(bukan\s+(?:cuma|hanya)\b.{1,60}\btapi\s+juga\b|not\s+(?:just|only)\b.{1,60}\b(?:it's|but\s+also)\b)/i;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function platformDisplayName(platform: CaptionPlatform): string {
  if (platform === "tiktok") return "TikTok";
  if (platform === "instagram") return "Instagram Reels";
  return "YouTube Shorts";
}

export function auditShortsTitle(title: string): CopyIssue | null {
  const clean = (title || "").trim();
  if (!clean) return null;
  if (clean.length > 58) {
    return {
      rule: "SEO",
      message: `Judul ${clean.length} karakter, berisiko terpotong di Shorts. Idealnya 40 sampai 58 karakter.`,
    };
  }
  return null;
}

export function auditCaption(text: string, platform?: CaptionPlatform): CopyIssue[] {
  const issues: CopyIssue[] = [];
  const raw = text || "";
  if (!raw.trim()) return issues;
  const lowered = raw.toLowerCase();

  if (raw.includes("\u2014") || raw.includes("\u2013") || raw.includes(" -- ")) {
    issues.push({
      rule: "R-02",
      message: "Hindari em dash atau tanda hubung ganda (--). Gunakan koma atau titik.",
    });
  }

  const hitBuzz = AI_BUZZWORDS.filter((w) =>
    new RegExp(`\\b${escapeRegex(w)}\\b`, "i").test(lowered)
  );
  if (hitBuzz.length > 0) {
    issues.push({
      rule: "R-16",
      message: `Ada kata klise AI (${hitBuzz.slice(0, 3).join(", ")}). Ganti dengan detail kejadian nyata.`,
    });
  }

  const hitTropes = AI_TROPES.filter((t) => lowered.includes(t));
  if (hitTropes.length > 0) {
    issues.push({
      rule: "R-36",
      message: `Ada pembuka atau penutup klise AI (${hitTropes.slice(0, 2).join(", ")}). Langsung masuk ke inti momen.`,
    });
  }

  if (NEG_PARALLEL_RE.test(raw)) {
    issues.push({
      rule: "R-36",
      message: "Pola 'bukan cuma X, tapi juga Y' terasa template. Tulis langsung poin utamanya.",
    });
  }

  const bodyLines = raw.split(/\r?\n/).filter((ln) => !ln.trim().startsWith("#"));
  const bodyText = bodyLines.join("\n").trim();

  if (new RegExp(ALLCAPS_RUN_RE.source).test(bodyText)) {
    issues.push({
      rule: "R-36",
      message: "Hindari deretan kata HURUF BESAR untuk penekanan. Tulis normal agar lebih natural.",
    });
  }

  const quoteMatches = bodyText.match(/"[^"\n]{1,60}"/g) || [];
  if (quoteMatches.length >= 4) {
    issues.push({
      rule: "R-36",
      message: "Terlalu banyak tanda kutip. Pakai tanda kutip hanya untuk ucapan langsung di video.",
    });
  }

  const handles = bodyText.match(/@[A-Za-z0-9._]{2,}/g) || [];
  const handleCounts = new Map<string, string>();
  for (const h of handles) {
    const key = h.toLowerCase();
    if (handleCounts.has(key)) {
      issues.push({
        rule: "COPY",
        message: `Handle ${h} disebut lebih dari sekali. Cukup tag 1 kali secara natural.`,
      });
      break;
    }
    handleCounts.set(key, h);
  }

  if (platform === "tiktok" && bodyText.length > 240) {
    issues.push({
      rule: "TT",
      message: `Caption TikTok ${bodyText.length} karakter. Ringkas di bawah 240 karakter dan tahan punchline di video.`,
    });
  }

  const hashtags = raw.match(/#[A-Za-z0-9_]+/g) || [];
  if (hashtags.length > 7) {
    issues.push({
      rule: "R-36",
      message: `Terlalu banyak hashtag (${hashtags.length}). Fokuskan ke 4 sampai 5 hashtag relevan.`,
    });
  }

  if (platform) {
    const forbidden = FORBIDDEN_PLATFORM_TAGS[platform];
    const leaked = hashtags.filter((tag) => forbidden.has(tag.toLowerCase()));
    if (leaked.length > 0) {
      issues.push({
        rule: "PLAT",
        message: `Hashtag ${leaked.slice(0, 2).join(", ")} kurang cocok untuk ${platformDisplayName(platform)}. Klik Rapikan untuk membersihkan.`,
      });
    }
  }

  return issues;
}

export function cleanCaptionAntislop(text: string, platform?: CaptionPlatform): string {
  const lines = (text || "").replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  const seenBodyHandles = new Set<string>();
  const forbiddenTags = platform ? FORBIDDEN_PLATFORM_TAGS[platform] : null;

  for (const line of lines) {
    let s = line.trim();
    if (!s) {
      out.push("");
      continue;
    }

    const tokens = s.split(/\s+/);
    if (s.startsWith("#") && tokens.every((tok) => tok.startsWith("#"))) {
      const seen: string[] = [];
      for (const tag of tokens) {
        const lowerTag = tag.toLowerCase();
        if (forbiddenTags && forbiddenTags.has(lowerTag)) continue;
        if (!seen.some((t) => t.toLowerCase() === lowerTag)) {
          seen.push(tag);
        }
      }
      if (seen.length > 0) {
        out.push(seen.slice(0, 5).join(" "));
      }
      continue;
    }

    s = s.replace(/\s*[\u2014\u2013]\s*/g, ", ");
    s = s.replace(/\s+--\s+/g, ", ");

    for (const trope of AI_TROPES) {
      s = s.replace(new RegExp(`\\b${escapeRegex(trope)}[.!?,:\\s]*`, "gi"), "");
    }

    s = s.replace(ALLCAPS_RUN_RE, (run) =>
      run
        .split(/\s+/)
        .map((w, idx) => {
          if (KEEP_UPPER.has(w)) return w;
          return idx === 0 ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase();
        })
        .join(" ")
    );

    s = s.replace(/\s{2,}/g, " ").replace(/\s+([,.!?])/g, "$1").trim();

    const sourceHandleMatch = s.match(/^Sumber:\s*(@[A-Za-z0-9._]{2,})\b/i);
    if (sourceHandleMatch && seenBodyHandles.has(sourceHandleMatch[1].toLowerCase())) {
      continue;
    }

    for (const h of s.match(/@[A-Za-z0-9._]{2,}/g) || []) {
      seenBodyHandles.add(h.toLowerCase());
    }

    out.push(s);
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function buildAntislopDraft(params: {
  title: string;
  channel?: string;
  creatorHandle?: string;
  defaultHashtags?: string;
  platform?: CaptionPlatform;
}): string {
  const cleanTitle = cleanCaptionAntislop(params.title || "").replace(/[.!?]+$/, "");
  const channel = (params.channel || "").trim();
  const handle = (params.creatorHandle || "").trim();
  const platform = params.platform;
  const validChannel =
    channel &&
    channel !== "Unggahan Manual" &&
    channel !== "Worker Laptop"
      ? channel
      : "";

  const parts: string[] = [];

  if (platform === "tiktok") {
    const opener = cleanTitle
      ? handle
        ? `${cleanTitle} bareng ${handle}.`
        : `${cleanTitle}.`
      : handle
      ? `Momen dari live ${handle}.`
      : "";
    if (opener) {
      parts.push(`${opener} Kalian sadar di detik berapa?`);
    }
  } else if (platform === "instagram") {
    const opener = cleanTitle
      ? handle
        ? `${cleanTitle} di live ${handle}.`
        : `${cleanTitle}.`
      : handle
      ? `Momen dari live ${handle}.`
      : "";
    if (opener) {
      parts.push(`${opener} Kirim ke temen mabar yang reaksinya pasti sama.`);
    }
  } else if (platform === "youtube") {
    const context = cleanTitle
      ? handle
        ? `Momen ${handle}: ${cleanTitle}.`
        : `${cleanTitle}.`
      : handle
      ? `Cuplikan live ${handle}.`
      : "";
    if (context) {
      parts.push(context);
    }
    if (validChannel && (!handle || validChannel.toLowerCase() !== handle.replace(/^@/, "").toLowerCase())) {
      parts.push(`Channel: ${validChannel}`);
    }
  } else {
    if (cleanTitle) {
      parts.push(`${cleanTitle}.`);
    }
    if (handle) {
      if (validChannel && validChannel.toLowerCase() !== handle.replace(/^@/, "").toLowerCase()) {
        parts.push(`Sumber: ${handle} (${validChannel})`);
      } else {
        parts.push(`Sumber: ${handle}`);
      }
    } else if (validChannel && !cleanTitle.toLowerCase().includes(validChannel.toLowerCase())) {
      parts.push(`Sumber: ${validChannel}.`);
    }
  }

  const forbiddenTags = platform ? FORBIDDEN_PLATFORM_TAGS[platform] : null;
  const tags: string[] = [];
  const pushTag = (rawTag: string) => {
    const tag = rawTag.trim();
    if (!tag.startsWith("#")) return;
    const lower = tag.toLowerCase();
    if (forbiddenTags && forbiddenTags.has(lower)) return;
    if (!tags.some((t) => t.toLowerCase() === lower)) {
      tags.push(tag);
    }
  };

  const chSlug = validChannel.replace(/[^A-Za-z0-9]+/g, "");
  if (chSlug.length >= 3) {
    pushTag(`#${chSlug}`);
  }
  const extra = (params.defaultHashtags || "").match(/#[A-Za-z0-9_]+/g) || [];
  for (const tag of extra) {
    pushTag(tag);
  }
  for (const fb of PLATFORM_FALLBACK_TAGS[platform || "default"]) {
    if (tags.length >= 5) break;
    pushTag(fb);
  }

  if (tags.length > 0) {
    parts.push(tags.slice(0, 5).join(" "));
  }
  return cleanCaptionAntislop(parts.join("\n\n"), platform);
}
