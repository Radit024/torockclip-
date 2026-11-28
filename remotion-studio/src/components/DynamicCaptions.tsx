import React, { useMemo } from "react";
import { createTikTokStyleCaptions, type Caption } from "@remotion/captions";
import { loadFont } from "@remotion/google-fonts/Montserrat";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { CameraSegment, CaptionItem, SpeakerStyle } from "../schema";

const { fontFamily } = loadFont("normal", {
  weights: ["800", "900"],
  subsets: ["latin"],
});

const { fontFamily: italicFontFamily } = loadFont("italic", {
  weights: ["800", "900"],
  subsets: ["latin"],
});

type DynamicCaptionsProps = {
  readonly captions: CaptionItem[];
  readonly accentColor: string;
  readonly uppercase: boolean;
  readonly position: "bottom" | "middle" | "top";
  readonly captionStyle?: "classic" | "nyoman" | "wielino";
  readonly speakerStyles?: Record<string, SpeakerStyle>;
  readonly cameraSegments?: CameraSegment[];
};

type StyledBurst = {
  startMs: number;
  endMs: number;
  speaker: string;
  words: CaptionItem[];
};

const DEFAULT_SPEAKER_STYLES: Record<string, SpeakerStyle> = {
  host: { fill: "#FFFFFF", stroke: "#000000", glow: "rgba(0,0,0,0.9)" },
  guest: { fill: "#FFFFFF", stroke: "#3A0010", glow: "#FF2A55" },
  room: { fill: "#FFFFFF", stroke: "#002436", glow: "#00D4FF" },
};

export const DynamicCaptions: React.FC<DynamicCaptionsProps> = ({
  captions,
  accentColor,
  uppercase,
  position,
  captionStyle = "classic",
  speakerStyles = {},
  cameraSegments = [],
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;
  const currentSec = frame / fps;
  const currentMs = currentSec * 1000;
  const activeCam = cameraSegments.find(
    (seg) => currentSec >= seg.start && currentSec < seg.end,
  );

  // Classic Remotion karaoke style
  const classicPages = useMemo(() => {
    if (captionStyle !== "classic" || !captions.length) return [];
    const normalized: Caption[] = captions.map((item, idx) => ({
      text: idx === 0 ? item.text.trimStart() : ` ${item.text.trim()}`,
      startMs: item.startMs,
      endMs: item.endMs,
      timestampMs: item.timestampMs ?? (item.startMs + item.endMs) / 2,
      confidence: item.confidence ?? null,
    }));
    const { pages } = createTikTokStyleCaptions({
      captions: normalized,
      combineTokensWithinMilliseconds: 950,
    });
    return pages;
  }, [captions, captionStyle]);

  // Nyoman / Wielino 1-3 word bursts grouped by speaker & natural rhythm
  const styledBursts = useMemo<StyledBurst[]>(() => {
    if (captionStyle === "classic" || !captions.length) return [];
    const bursts: StyledBurst[] = [];
    let cur: CaptionItem[] = [];
    let curSpeaker = captions[0].speaker || "host";

    const flush = () => {
      if (!cur.length) return;
      bursts.push({
        startMs: cur[0].startMs,
        endMs: cur[cur.length - 1].endMs,
        speaker: curSpeaker,
        words: cur,
      });
      cur = [];
    };

    for (let i = 0; i < captions.length; i++) {
      const w = captions[i];
      const sp = w.speaker || "host";
      const prev = cur[cur.length - 1];
      const gap = prev ? w.startMs - prev.endMs : 0;
      const curTextLen = cur.reduce((acc, x) => acc + x.text.length + 1, 0);

      if (
        cur.length > 0 &&
        (sp !== curSpeaker ||
          cur.length >= 3 ||
          gap > 360 ||
          curTextLen + w.text.length > 18)
      ) {
        flush();
      }
      curSpeaker = sp;
      cur.push(w);
      if (/[.?!]$/.test(w.text.trim())) {
        flush();
      }
    }
    flush();
    return bursts;
  }, [captions, captionStyle]);

  if (captionStyle !== "classic") {
    const activeBurst = styledBursts.find((b, idx) => {
      const nextStart = styledBursts[idx + 1]?.startMs ?? b.endMs + 400;
      const holdEnd = Math.min(nextStart, b.endMs + 320);
      return currentMs >= b.startMs && currentMs < holdEnd;
    });
    if (!activeBurst) return null;

    const burstStartFrame = Math.round((activeBurst.startMs / 1000) * fps);
    const localFrame = Math.max(0, frame - burstStartFrame);
    const enterScale = interpolate(localFrame, [0, 5], [0.84, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.spring({ damping: 14, stiffness: 320 }),
    });

    const mergedStyles = { ...DEFAULT_SPEAKER_STYLES, ...speakerStyles };
    const spStyle = mergedStyles[activeBurst.speaker] || mergedStyles.host;
    const isWielino = captionStyle === "wielino";
    const useItalic = spStyle.italic ?? isWielino;
    const useUpper = isWielino ? true : uppercase;

    // Face & focal-object clear zone placement:
    // - explicit activeCam.captionY wins
    // - split_duo -> 50% (right on the seam between top & bottom subjects)
    // - blur_fill -> 70.5% (below the 16:9 video frame in blurred safe margin, above TikTok UI)
    // - closeup -> 69% (below face/chin & hand gestures, safely above TikTok bottom UI)
    let resolvedY = isWielino ? 66 : 69;
    if (activeCam?.captionY !== undefined) {
      resolvedY = activeCam.captionY;
    } else if (activeCam?.mode === "gaming_split") {
      resolvedY = 36;
    } else if (activeCam?.mode === "facecam_closeup") {
      resolvedY = 70;
    } else if (activeCam?.mode === "split_duo") {
      resolvedY = 50;
    } else if (activeCam?.mode === "blur_fill") {
      resolvedY = activeCam.blurBg ? 60 : 70.5;
    } else if (activeCam?.mode === "closeup") {
      resolvedY = 69;
    } else if (position === "top") {
      resolvedY = 26;
    } else if (position === "bottom") {
      resolvedY = 71;
    }
    const topPos = `${resolvedY}%`;

    const phrase = activeBurst.words
      .map((w) => {
        const clean = w.text.trim();
        return useUpper ? clean.toUpperCase() : clean;
      })
      .join(" ");

    const fontSize = isVertical ? (isWielino ? 62 : 60) : 48;
    const glowShadow =
      spStyle.glow && spStyle.glow !== "rgba(0,0,0,0.9)"
        ? `0 0 18px ${spStyle.glow}, 0 0 36px ${spStyle.glow}, 0 6px 14px rgba(0,0,0,0.95)`
        : "0 5px 0 rgba(0,0,0,0.95), 0 8px 20px rgba(0,0,0,0.85)";

    return (
      <div
        style={{
          position: "absolute",
          top: topPos,
          left: isVertical ? 56 : 120,
          right: isVertical ? 56 : 120,
          transform: "translateY(-50%)",
          display: "flex",
          justifyContent: "center",
          pointerEvents: "none",
          zIndex: 25,
        }}
      >
        <div
          style={{
            fontFamily: useItalic ? italicFontFamily : fontFamily,
            fontStyle: useItalic ? "italic" : "normal",
            fontWeight: 900,
            fontSize,
            lineHeight: 1.12,
            textAlign: "center",
            letterSpacing: isWielino ? "0.01em" : "-0.02em",
            color: spStyle.fill || "#FFFFFF",
            scale: `${enterScale}`,
            textShadow: glowShadow,
            WebkitTextStroke: isVertical
              ? `12px ${spStyle.stroke || "#000000"}`
              : `8px ${spStyle.stroke || "#000000"}`,
            paintOrder: "stroke fill",
          }}
        >
          {phrase}
        </div>
      </div>
    );
  }

  // Fallback classic karaoke behavior
  if (!classicPages.length) return null;
  const activePage = classicPages.find((page, index) => {
    const nextStart = classicPages[index + 1]?.startMs ?? page.startMs + 2400;
    const endMs = Math.min(nextStart, page.startMs + 2600);
    return currentMs >= page.startMs && currentMs < endMs;
  });
  if (!activePage) return null;

  const pageStartFrame = Math.round((activePage.startMs / 1000) * fps);
  const localFrame = Math.max(0, frame - pageStartFrame);
  const enterScale = interpolate(localFrame, [0, 6], [0.9, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 14, stiffness: 260 }),
  });

  const bottomOffset = isVertical
    ? position === "bottom"
      ? 390
      : position === "middle"
        ? 860
        : 1320
    : 84;
  const fontSize = isVertical ? 66 : 52;

  return (
    <div
      style={{
        position: "absolute",
        left: isVertical ? 64 : 140,
        right: isVertical ? 64 : 140,
        bottom: bottomOffset,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          fontFamily,
          fontWeight: 900,
          fontSize,
          lineHeight: 1.15,
          textAlign: "center",
          letterSpacing: "-0.01em",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: isVertical ? 30 : 22,
          rowGap: 8,
          scale: `${enterScale}`,
          textShadow: "0 6px 0 rgba(0,0,0,0.95), 0 0 22px rgba(0,0,0,0.75)",
          WebkitTextStroke: isVertical ? "3px #000000" : "2px #000000",
          paintOrder: "stroke fill",
        }}
      >
        {activePage.tokens.map((token, idx) => {
          const isActive = currentMs >= token.fromMs && currentMs < token.toMs;
          const cleaned = token.text.trim();
          const displayText = uppercase ? cleaned.toUpperCase() : cleaned;
          return (
            <span
              key={`${token.fromMs}-${idx}`}
              style={{
                display: "inline-block",
                color: isActive ? accentColor : "#FFFFFF",
                scale: isActive ? "1.06" : "1",
              }}
            >
              {displayText}
            </span>
          );
        })}
      </div>
    </div>
  );
};
