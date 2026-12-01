import React, { useMemo } from "react";
import { createTikTokStyleCaptions, type Caption } from "@remotion/captions";
import { loadFont } from "@remotion/google-fonts/Montserrat";
import { loadFont as loadNunito } from "@remotion/google-fonts/Nunito";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { CameraSegment, CaptionItem, MemeEffect, SpeakerStyle } from "../schema";

const { fontFamily } = loadFont("normal", {
  weights: ["600", "800", "900"],
  subsets: ["latin"],
});

const { fontFamily: italicFontFamily } = loadFont("italic", {
  weights: ["800", "900"],
  subsets: ["latin"],
});

const { fontFamily: roundedFontFamily } = loadNunito("normal", {
  weights: ["800", "900"],
  subsets: ["latin"],
});

type DynamicCaptionsProps = {
  readonly captions: CaptionItem[];
  readonly accentColor: string;
  readonly uppercase: boolean;
  readonly position: "bottom" | "middle" | "top";
  readonly captionStyle?:
    | "classic"
    | "nyoman"
    | "wielino"
    | "punchline_setup"
    | "simple_clean";
  readonly wordsPerLine?: number;
  readonly speakerStyles?: Record<string, SpeakerStyle>;
  readonly cameraSegments?: CameraSegment[];
  readonly effects?: MemeEffect[];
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
  wordsPerLine = 1,
  speakerStyles = {},
  cameraSegments = [],
  effects = [],
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isVertical = height > width;
  const currentSec = frame / fps;
  const currentMs = currentSec * 1000;
  const maxWords = Math.max(1, Math.round(wordsPerLine || 1));
  const isSingleWord = maxWords === 1;
  const activeCam = cameraSegments.find(
    (seg) => currentSec >= seg.start && currentSec < seg.end,
  );

  const suppressedByEffect = effects.some((ef) => {
    if (ef.type === "blackout_drop") {
      return currentSec >= ef.at && currentSec < ef.at + ef.duration;
    }
    if (ef.type === "word_slam" && ef.hideCaptions !== false) {
      return currentSec >= ef.at && currentSec < ef.at + ef.duration;
    }
    return false;
  });

  // Classic Remotion karaoke style (multi-word pages when wordsPerLine > 1)
  const classicPages = useMemo(() => {
    if (captionStyle !== "classic" || isSingleWord || !captions.length) return [];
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
  }, [captions, captionStyle, isSingleWord]);

  // Word-by-word (default maxWords=1) or grouped 1-N word bursts by speaker & natural rhythm
  const styledBursts = useMemo<StyledBurst[]>(() => {
    if ((captionStyle === "classic" && !isSingleWord) || !captions.length) return [];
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
      if (!w.text.trim()) continue;
      const sp = w.speaker || "host";
      const prev = cur[cur.length - 1];
      const gap = prev ? w.startMs - prev.endMs : 0;
      const curTextLen = cur.reduce((acc, x) => acc + x.text.length + 1, 0);

      if (
        cur.length > 0 &&
        (sp !== curSpeaker ||
          cur.length >= maxWords ||
          gap > 360 ||
          curTextLen + w.text.length > 18)
      ) {
        flush();
      }
      curSpeaker = sp;
      cur.push(w);
      if (maxWords === 1 || /[.?!]$/.test(w.text.trim())) {
        flush();
      }
    }
    flush();
    return bursts;
  }, [captions, captionStyle, isSingleWord, maxWords]);

  if (suppressedByEffect) return null;

  if (captionStyle !== "classic" || isSingleWord) {
    const activeBurst = styledBursts.find((b, idx) => {
      const nextStart = styledBursts[idx + 1]?.startMs ?? b.endMs + 340;
      const holdPad = isSingleWord ? 260 : 320;
      const holdEnd = Math.min(nextStart, b.endMs + holdPad);
      return currentMs >= b.startMs && currentMs < holdEnd;
    });
    if (!activeBurst) return null;

    const isQuietSetup =
      captionStyle === "punchline_setup" || activeBurst.speaker === "setup";

    if (isQuietSetup) {
      const phrase = activeBurst.words.map((w) => w.text.trim()).join(" ");
      const yPct = activeCam?.captionY ?? 72;
      return (
        <div
          style={{
            position: "absolute",
            top: `${yPct}%`,
            left: isVertical ? 72 : 140,
            right: isVertical ? 72 : 140,
            transform: "translateY(-50%)",
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
            zIndex: 25,
          }}
        >
          <div
            style={{
              fontFamily,
              fontWeight: 600,
              fontSize: isVertical ? 38 : 34,
              lineHeight: 1.24,
              textAlign: "center",
              color: "rgba(232, 235, 240, 0.88)",
              textShadow: "0 2px 10px rgba(0,0,0,0.92)",
            }}
          >
            {phrase}
          </div>
        </div>
      );
    }

    const isSimpleClean = captionStyle === "simple_clean";
    if (isSimpleClean) {
      const simpleDefaults: Record<string, SpeakerStyle> = {
        host: { fill: "#38A83B", stroke: "#FFFFFF", glow: "rgba(0,0,0,0.42)" },
        friend: { fill: "#E64980", stroke: "#FFFFFF", glow: "rgba(0,0,0,0.42)" },
        guest: { fill: "#E64980", stroke: "#FFFFFF", glow: "rgba(0,0,0,0.42)" },
        chat: { fill: "#2B8A3E", stroke: "#FFFFFF", glow: "rgba(0,0,0,0.42)" },
      };
      const spStyle =
        speakerStyles[activeBurst.speaker] ||
        simpleDefaults[activeBurst.speaker] ||
        simpleDefaults.host;

      const burstStartFrame = Math.round((activeBurst.startMs / 1000) * fps);
      const localFrame = Math.max(0, frame - burstStartFrame);
      const enterScale = interpolate(localFrame, [0, 5], [0.86, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.spring({ damping: 15, stiffness: 300 }),
      });

      const activeMotionGag = effects.find(
        (ef): ef is Extract<MemeEffect, { type: "motion_gag" }> =>
          ef.type === "motion_gag" &&
          ef.backdrop !== "none" &&
          currentSec >= ef.at + (ef.phase2At ?? 0.6) &&
          currentSec < ef.at + ef.duration,
      );

      let resolvedY = 69;
      if (activeMotionGag) {
        resolvedY = activeMotionGag.captionY ?? 69;
      } else if (activeCam?.captionY !== undefined) {
        resolvedY = activeCam.captionY;
      } else if (activeCam?.mode === "gaming_split") {
        resolvedY = 36;
      } else if (activeCam?.mode === "split_duo") {
        resolvedY = 50;
      } else if (activeCam?.mode === "blur_fill") {
        resolvedY = 71;
      } else if (activeCam?.mode === "facecam_closeup") {
        resolvedY = 70;
      }

      const phrase = activeBurst.words.map((w) => w.text.trim()).join(" ");
      const strokeColor = spStyle.stroke || "#FFFFFF";
      const fillColor = spStyle.fill || "#38A83B";

      return (
        <div
          style={{
            position: "absolute",
            top: `${resolvedY}%`,
            left: isVertical ? 58 : 120,
            right: isVertical ? 58 : 120,
            transform: "translateY(-50%)",
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
            zIndex: 25,
          }}
        >
          <div
            style={{
              fontFamily: roundedFontFamily,
              fontWeight: 900,
              fontSize: isVertical ? 62 : 50,
              lineHeight: 1.12,
              textAlign: "center",
              letterSpacing: "-0.01em",
              color: fillColor,
              scale: `${enterScale}`,
              WebkitTextStroke: isVertical
                ? `15px ${strokeColor}`
                : `10px ${strokeColor}`,
              paintOrder: "stroke fill",
              filter: "drop-shadow(0 6px 12px rgba(0,0,0,0.45))",
            }}
          >
            {phrase}
          </div>
        </div>
      );
    }

    const burstStartFrame = Math.round((activeBurst.startMs / 1000) * fps);
    const localFrame = Math.max(0, frame - burstStartFrame);
    const enterScale = interpolate(localFrame, [0, isSingleWord ? 4 : 5], [0.82, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.spring({ damping: 14, stiffness: 340 }),
    });

    const mergedStyles = { ...DEFAULT_SPEAKER_STYLES, ...speakerStyles };
    const spStyle = mergedStyles[activeBurst.speaker] || mergedStyles.host;
    const isClassicSingle = captionStyle === "classic" && isSingleWord;
    const isWielino = captionStyle === "wielino";
    const useItalic = isClassicSingle ? false : (spStyle.italic ?? isWielino);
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
    } else if (position === "middle") {
      resolvedY = 50;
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

    const fontSize = isSingleWord
      ? isVertical
        ? 74
        : 56
      : isVertical
        ? isWielino
          ? 62
          : 60
        : 48;
    const textColor = isClassicSingle
      ? accentColor || "#FFD43B"
      : spStyle.fill || "#FFFFFF";
    const glowShadow =
      !isClassicSingle && spStyle.glow && spStyle.glow !== "rgba(0,0,0,0.9)"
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
            color: textColor,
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
