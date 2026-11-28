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

const ALLCAPS_RUN_RE = /\b([A-Z]{3,}(?:\s+[A-Z]{3,}){2,})\b/g;
const NEG_PARALLEL_RE =
  /\b(bukan\s+(?:cuma|hanya)\b.{1,60}\btapi\s+juga\b|not\s+(?:just|only)\b.{1,60}\b(?:it's|but\s+also)\b)/i;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function auditCaption(text: string): CopyIssue[] {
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
  const bodyText = bodyLines.join("\n");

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

  const hashtags = raw.match(/#[A-Za-z0-9_]+/g) || [];
  if (hashtags.length > 7) {
    issues.push({
      rule: "R-36",
      message: `Terlalu banyak hashtag (${hashtags.length}). Fokuskan ke 4 sampai 5 hashtag relevan.`,
    });
  }

  return issues;
}

export function cleanCaptionAntislop(text: string): string {
  const lines = (text || "").replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];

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
        if (!seen.some((t) => t.toLowerCase() === tag.toLowerCase())) {
          seen.push(tag);
        }
      }
      out.push(seen.slice(0, 5).join(" "));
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
  defaultHashtags?: string;
}): string {
  const cleanTitle = cleanCaptionAntislop(params.title || "");
  const channel = (params.channel || "").trim();
  const parts: string[] = [];

  if (cleanTitle) {
    parts.push(cleanTitle.endsWith(".") || cleanTitle.endsWith("?") || cleanTitle.endsWith("!") ? cleanTitle : `${cleanTitle}.`);
  }
  if (
    channel &&
    channel !== "Unggahan Manual" &&
    channel !== "Worker Laptop" &&
    !cleanTitle.toLowerCase().includes(channel.toLowerCase())
  ) {
    parts.push(`Sumber: ${channel}.`);
  }

  const tags: string[] = [];
  const chSlug = channel.replace(/[^A-Za-z0-9]+/g, "");
  if (chSlug.length >= 3 && channel !== "Unggahan Manual" && channel !== "Worker Laptop") {
    tags.push(`#${chSlug}`);
  }
  const extra = (params.defaultHashtags || "").match(/#[A-Za-z0-9_]+/g) || [];
  for (const tag of extra) {
    if (!tags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      tags.push(tag);
    }
  }
  for (const fb of ["#klip", "#reels", "#tiktokindonesia"]) {
    if (tags.length >= 5) break;
    if (!tags.some((t) => t.toLowerCase() === fb.toLowerCase())) {
      tags.push(fb);
    }
  }

  if (tags.length > 0) {
    parts.push(tags.slice(0, 5).join(" "));
  }
  return cleanCaptionAntislop(parts.join("\n\n"));
}
