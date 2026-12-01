import React from "react";
import { Audio, Video } from "@remotion/media";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont } from "@remotion/google-fonts/Montserrat";
import { noise2D } from "@remotion/noise";
import {
  AbsoluteFill,
  AnimatedImage,
  CanvasImage,
  Easing,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { CameraSegment, MemeEffect } from "../schema";
import {
  ContextNoteOverlay,
  HyperframesOverlay,
  SpeakerAvatarOverlay,
  SpeedLinesOverlay,
} from "./AerebusaiiiEffects";
import { MotionGagOverlay } from "./MotionGagOverlay";

const { fontFamily } = loadFont("normal", {
  weights: ["700", "800", "900"],
  subsets: ["latin"],
});

const { fontFamily: italicFontFamily } = loadFont("italic", {
  weights: ["800", "900"],
  subsets: ["latin"],
});

const { fontFamily: impactFontFamily } = loadAnton("normal", {
  weights: ["400"],
  subsets: ["latin"],
});

export const resolveAssetSrc = (asset: string): string => {
  if (
    asset.startsWith("http://") ||
    asset.startsWith("https://") ||
    asset.startsWith("data:")
  ) {
    return asset;
  }
  return staticFile(asset.replace(/^\/+/, ""));
};

const PopupVisual: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "meme_popup" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(8, Math.round(effect.duration * fps));

  const enterScale = interpolate(frame, [0, 8], [0.35, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 12, stiffness: 260 }),
  });

  const exitOpacity = interpolate(
    frame,
    [Math.max(8, durationFrames - 6), durationFrames],
    [1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  const src = resolveAssetSrc(effect.asset);
  const finalOpacity = exitOpacity * (effect.opacity ?? 1);
  const blendMode = effect.blendMode ?? "normal";
  const isBorderless = Boolean(effect.borderless);
  const isSoftEdge = Boolean(effect.softEdge);
  const rotateDeg = effect.rotate ?? 0;
  const softMask = isSoftEdge
    ? "radial-gradient(ellipse 88% 86% at 50% 50%, #000 60%, transparent 100%)"
    : undefined;

  if (effect.position === "fullscreen") {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: isBorderless ? "transparent" : "rgba(0,0,0,0.88)",
          justifyContent: "center",
          alignItems: "center",
          opacity: finalOpacity,
          mixBlendMode: blendMode,
          pointerEvents: "none",
          zIndex: 30,
        }}
      >
        <div
          style={{
            width: "100%",
            maxHeight: "100%",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            scale: `${enterScale}`,
          }}
        >
          {effect.mediaType === "video" ? (
            <Video
              src={src}
              muted={effect.muted}
              volume={effect.volume}
              objectFit="contain"
              style={{ width: "100%", maxHeight: 1920 }}
            />
          ) : effect.mediaType === "gif" ? (
            <AnimatedImage
              src={src}
              style={{ width: "100%", height: "auto", display: "block" }}
            />
          ) : (
            <CanvasImage
              src={src}
              style={{ width: "100%", height: "auto", display: "block" }}
            />
          )}
        </div>
      </AbsoluteFill>
    );
  }

  const posStyle: React.CSSProperties =
    effect.position === "custom"
      ? {
          top: `${effect.yPercent ?? 58}%`,
          left: `${effect.xPercent ?? 50}%`,
          transform: "translate(-50%, -50%)",
        }
      : effect.position === "top-left"
        ? { top: 260, left: 48 }
        : effect.position === "top-right"
          ? { top: 260, right: 48 }
          : effect.position === "bottom-left"
            ? { bottom: 520, left: 48 }
            : effect.position === "bottom-right"
              ? { bottom: 520, right: 48 }
              : {
                  top: "58%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                };

  return (
    <div
      style={{
        position: "absolute",
        ...posStyle,
        width: effect.size,
        maxHeight: isBorderless ? undefined : effect.size,
        borderRadius: isBorderless ? 0 : 22,
        border: isBorderless ? "none" : "4px solid rgba(255,255,255,0.22)",
        overflow: isBorderless ? "visible" : "hidden",
        boxShadow: isBorderless ? "none" : "0 20px 52px rgba(0,0,0,0.68)",
        filter: isBorderless && !isSoftEdge
          ? "drop-shadow(0 8px 20px rgba(0,0,0,0.68))"
          : undefined,
        WebkitMaskImage: softMask,
        maskImage: softMask,
        mixBlendMode: blendMode,
        scale: `${enterScale}`,
        rotate: `${rotateDeg}deg`,
        opacity: finalOpacity,
        pointerEvents: "none",
        zIndex: 22,
      }}
    >
      {effect.mediaType === "video" ? (
        <Video
          src={src}
          muted={effect.muted}
          volume={effect.volume}
          objectFit={isBorderless ? "contain" : "cover"}
          style={{
            width: "100%",
            height: isBorderless ? "auto" : "100%",
            display: "block",
          }}
        />
      ) : effect.mediaType === "gif" ? (
        <AnimatedImage
          src={src}
          style={{ width: "100%", height: "auto", display: "block" }}
        />
      ) : (
        <CanvasImage
          src={src}
          style={{ width: "100%", height: "auto", display: "block" }}
        />
      )}
    </div>
  );
};

const ChatSpotlightOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "chat_spotlight" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(10, Math.round(effect.duration * fps));

  const enterScale = interpolate(frame, [0, 7], [0.76, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 14, stiffness: 280 }),
  });

  const exitOpacity = interpolate(
    frame,
    [Math.max(8, durationFrames - 5), durationFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  if (effect.variant === "simple_light") {
    const tagColor = effect.authorColor || "#4CAF50";
    const yPct = effect.yPercent ?? 76;
    return (
      <div
        style={{
          position: "absolute",
          top: `${yPct}%`,
          left: 64,
          right: 64,
          transform: "translateY(-50%)",
          display: "flex",
          justifyContent: "center",
          opacity: exitOpacity,
          pointerEvents: "none",
          zIndex: 26,
        }}
      >
        <div
          style={{
            position: "relative",
            maxWidth: 880,
            minWidth: 520,
            padding: "26px 36px",
            borderRadius: 24,
            backgroundColor: "rgba(255, 255, 255, 0.96)",
            border: `4px solid ${tagColor}`,
            boxShadow: "0 14px 36px rgba(0,0,0,0.38)",
            scale: `${enterScale}`,
          }}
        >
          <div
            style={{
              position: "absolute",
              top: -28,
              left: 26,
              padding: "6px 22px",
              borderRadius: 14,
              backgroundColor: tagColor,
              color: "#FFFFFF",
              fontFamily,
              fontWeight: 900,
              fontSize: 30,
              boxShadow: "0 4px 12px rgba(0,0,0,0.28)",
            }}
          >
            {effect.author}
          </div>
          <div
            style={{
              fontFamily,
              fontWeight: 900,
              fontSize: 40,
              lineHeight: 1.24,
              color: tagColor,
              textAlign: "center",
            }}
          >
            {effect.message}
          </div>
        </div>
      </div>
    );
  }

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: effect.dimBackground ? "rgba(0,0,0,0.42)" : "transparent",
        opacity: exitOpacity,
        pointerEvents: "none",
        zIndex: 20,
      }}
    >
      <div
        style={{
          marginTop: -460,
          maxWidth: 880,
          padding: "26px 34px",
          borderRadius: 24,
          backgroundColor: "rgba(18, 20, 26, 0.9)",
          border: "2px solid rgba(255,255,255,0.16)",
          boxShadow: "0 20px 52px rgba(0,0,0,0.7)",
          scale: `${enterScale}`,
          fontFamily,
          fontSize: 38,
          lineHeight: 1.32,
          color: "#F3F4F6",
          fontWeight: 700,
          textAlign: "left",
        }}
      >
        <span style={{ color: effect.authorColor, fontWeight: 900, marginRight: 10 }}>
          {effect.author}:
        </span>
        <span>{effect.message}</span>
      </div>
    </AbsoluteFill>
  );
};

const DramaticBanner: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "freeze_dramatic" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(10, Math.round(effect.duration * fps));

  const slamScale = interpolate(frame, [0, 8], [1.7, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const fadeOut = interpolate(
    frame,
    [Math.max(8, durationFrames - 6), durationFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        background:
          "radial-gradient(circle, rgba(0,0,0,0.08) 25%, rgba(0,0,0,0.72) 100%)",
        opacity: fadeOut,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: "100%",
          padding: "32px 24px",
          backgroundColor: "rgba(0, 0, 0, 0.78)",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontFamily,
            fontWeight: 900,
            fontSize: 92,
            letterSpacing: "0.08em",
            color: effect.accentColor,
            textTransform: "uppercase",
            textShadow: "0 8px 24px rgba(0,0,0,0.95)",
            scale: `${slamScale}`,
          }}
        >
          {effect.label}
        </span>
      </div>
    </AbsoluteFill>
  );
};

const FlashOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "flash_filter" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(4, Math.round(effect.duration * fps));

  if (effect.variant !== "red_flash") return null;

  const opacity = interpolate(frame, [0, 2, durationFrames], [0, 0.45, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#FF1E1E",
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};

const MicroTitleOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "micro_title" }>;
  readonly defaultY: number;
}> = ({ effect, defaultY }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(8, Math.round(effect.duration * fps));

  const enterScale = interpolate(frame, [0, 6], [0.78, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 13, stiffness: 300 }),
  });

  const enterOpacity = interpolate(frame, [0, 4], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const exitOpacity = interpolate(
    frame,
    [Math.max(6, durationFrames - 6), durationFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const yPct = effect.yPercent ?? defaultY;
  const textColor = effect.color ?? "#FFFFFF";
  const strokeColor = effect.strokeColor ?? "#000000";
  const fontSize = effect.fontSize ?? 52;
  const shadow = effect.glowColor
    ? `0 0 18px ${effect.glowColor}, 0 6px 14px rgba(0,0,0,0.95)`
    : "0 5px 0 rgba(0,0,0,0.95), 0 10px 22px rgba(0,0,0,0.88)";

  return (
    <div
      style={{
        position: "absolute",
        top: `${yPct}%`,
        left: 60,
        right: 60,
        transform: "translateY(-50%)",
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 28,
        opacity: Math.min(enterOpacity, exitOpacity),
      }}
    >
      <div
        style={{
          fontFamily: effect.italic ? italicFontFamily : fontFamily,
          fontStyle: effect.italic ? "italic" : "normal",
          fontWeight: 900,
          fontSize,
          lineHeight: 1.14,
          textAlign: "center",
          color: textColor,
          letterSpacing: "-0.01em",
          scale: `${enterScale}`,
          textShadow: shadow,
          WebkitTextStroke: `11px ${strokeColor}`,
          paintOrder: "stroke fill",
          whiteSpace: "pre-line",
        }}
      >
        {effect.text}
      </div>
    </div>
  );
};

const BlackoutDropOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "blackout_drop" }>;
}> = ({ effect }) => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#000000",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 35,
        pointerEvents: "none",
      }}
    >
      {effect.text.trim() ? (
        <div
          style={{
            fontFamily,
            fontWeight: 800,
            fontSize: 48,
            color: "rgba(255,255,255,0.9)",
            textAlign: "center",
            padding: "0 72px",
            letterSpacing: "0.02em",
          }}
        >
          {effect.text.trim()}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

const WordSlamOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "word_slam" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(6, Math.round(effect.duration * fps));

  const slamScale = interpolate(frame, [0, 4], [1.62, 1.0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  const fadeOut = interpolate(
    frame,
    [Math.max(4, durationFrames - 3), durationFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  let jx = 0;
  let jy = 0;
  if (effect.shake && frame < 6) {
    const decay = 1 - frame / 6;
    jx = noise2D("slam-x", frame * 1.4, 0) * 14 * decay;
    jy = noise2D("slam-y", 0, frame * 1.4) * 14 * decay;
  }

  const posStyle: React.CSSProperties =
    effect.position === "custom"
      ? {
          top: `${effect.yPercent ?? 35}%`,
          left: `${effect.xPercent ?? 50}%`,
          transform: "translate(-50%, -50%)",
          textAlign: "center",
          maxWidth: 920,
        }
      : effect.position === "top-left"
        ? { top: "24%", left: 54, textAlign: "left", maxWidth: 520 }
        : effect.position === "top-right"
          ? { top: "24%", right: 54, textAlign: "right", maxWidth: 520 }
          : effect.position === "top-center"
            ? {
                top: "22%",
                left: 54,
                right: 54,
                textAlign: "center",
              }
            : effect.position === "bottom-left"
              ? { bottom: "26%", left: 54, textAlign: "left", maxWidth: 540 }
              : effect.position === "bottom-right"
                ? { bottom: "26%", right: 54, textAlign: "right", maxWidth: 540 }
                : effect.position === "bottom-center"
                  ? {
                      bottom: "25%",
                      left: 54,
                      right: 54,
                      textAlign: "center",
                    }
                  : {
                      top: "48%",
                      left: 54,
                      right: 54,
                      transform: "translateY(-50%)",
                      textAlign: "center",
                    };

  const textColor = effect.color ?? "#FFFFFF";
  const strokeColor = effect.strokeColor ?? "#000000";
  const fontSize = effect.fontSize ?? 92;
  const rotate = effect.rotate ?? 0;

  return (
    <div
      style={{
        position: "absolute",
        ...posStyle,
        pointerEvents: "none",
        zIndex: 32,
        opacity: fadeOut,
      }}
    >
      <div
        style={{
          fontFamily: impactFontFamily,
          fontWeight: 400,
          fontSize,
          lineHeight: 1.02,
          letterSpacing: "0.02em",
          textTransform: "uppercase",
          color: textColor,
          WebkitTextStroke: `14px ${strokeColor}`,
          paintOrder: "stroke fill",
          textShadow: "0 8px 0 rgba(0,0,0,0.95), 0 14px 28px rgba(0,0,0,0.85)",
          scale: `${slamScale}`,
          rotate: `${rotate}deg`,
          translate: `${jx}px ${jy}px`,
          whiteSpace: "pre-line",
        }}
      >
        {effect.text}
      </div>
    </div>
  );
};

const CalloutPointerOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "callout_pointer" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const durationFrames = Math.max(8, Math.round(effect.duration * fps));

  const enter = interpolate(frame, [0, 7], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 13, stiffness: 260 }),
  });

  const exitOpacity = interpolate(
    frame,
    [Math.max(8, durationFrames - 5), durationFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const cx = (effect.xPercent / 100) * width;
  const cy = (effect.yPercent / 100) * height;
  const r = effect.radius;

  // Compute arrow start + label/sticker anchor based on arrowFrom
  const offset = r + 150;
  let ax = cx;
  let ay = cy - offset;
  let tx = cx;
  let ty = cy - r - 18;
  if (effect.arrowFrom === "bottom") {
    ax = cx;
    ay = cy + offset;
    tx = cx;
    ty = cy + r + 18;
  } else if (effect.arrowFrom === "left") {
    ax = cx - offset;
    ay = cy;
    tx = cx - r - 18;
    ty = cy;
  } else if (effect.arrowFrom === "right") {
    ax = cx + offset;
    ay = cy;
    tx = cx + r + 18;
    ty = cy;
  }

  // Slight curve midpoint for hand-drawn Wielino arrow feel
  const mx = (ax + tx) / 2 + (effect.arrowFrom === "top" || effect.arrowFrom === "bottom" ? -34 : 0);
  const my = (ay + ty) / 2 + (effect.arrowFrom === "left" || effect.arrowFrom === "right" ? -34 : 0);

  // Arrowhead angle
  const angle = Math.atan2(ty - my, tx - mx);
  const headLen = 28;
  const h1x = tx - headLen * Math.cos(angle - Math.PI / 6);
  const h1y = ty - headLen * Math.sin(angle - Math.PI / 6);
  const h2x = tx - headLen * Math.cos(angle + Math.PI / 6);
  const h2y = ty - headLen * Math.sin(angle + Math.PI / 6);

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        zIndex: 27,
        opacity: exitOpacity,
      }}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0 }}
      >
        {/* Red highlight circle */}
        <circle
          cx={cx}
          cy={cy}
          r={r * enter}
          fill="none"
          stroke={effect.color}
          strokeWidth={10}
          style={{ filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.85))" }}
        />
        {/* Curved arrow pointing to circle */}
        {effect.arrowFrom !== "none" ? (
          <g
            opacity={enter}
            style={{ filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.85))" }}
          >
            <path
              d={`M ${ax} ${ay} Q ${mx} ${my} ${tx} ${ty}`}
              fill="none"
              stroke={effect.color}
              strokeWidth={10}
              strokeLinecap="round"
            />
            <path
              d={`M ${h1x} ${h1y} L ${tx} ${ty} L ${h2x} ${h2y}`}
              fill="none"
              stroke={effect.color}
              strokeWidth={10}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : null}
      </svg>

      {/* Optional sticker or label anchored at tail of arrow */}
      {effect.sticker ? (
        <div
          style={{
            position: "absolute",
            left: ax,
            top: ay,
            transform: `translate(-50%, -50%) scale(${enter})`,
            width: effect.stickerSize,
            borderRadius: 18,
            overflow: "hidden",
            border: "4px solid rgba(255,255,255,0.92)",
            boxShadow: "0 14px 36px rgba(0,0,0,0.75)",
          }}
        >
          <CanvasImage
            src={resolveAssetSrc(effect.sticker)}
            style={{ width: "100%", height: "auto", display: "block" }}
          />
        </div>
      ) : null}

      {effect.label.trim() ? (
        <div
          style={{
            position: "absolute",
            left: ax,
            top: effect.sticker ? ay - effect.stickerSize * 0.62 : ay,
            transform: `translate(-50%, -50%) scale(${enter})`,
            fontFamily: impactFontFamily,
            fontSize: 56,
            letterSpacing: "0.03em",
            textTransform: "uppercase",
            color: "#FFFFFF",
            WebkitTextStroke: "10px #000000",
            paintOrder: "stroke fill",
            textShadow: "0 6px 14px rgba(0,0,0,0.95)",
            whiteSpace: "nowrap",
          }}
        >
          {effect.label.trim()}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

type MemeOverlayLayerProps = {
  readonly effects: MemeEffect[];
  readonly cameraSegments?: CameraSegment[];
};

export const MemeOverlayLayer: React.FC<MemeOverlayLayerProps> = ({
  effects,
  cameraSegments = [],
}) => {
  const { fps } = useVideoConfig();

  const resolveMicroTitleY = (atSec: number): number => {
    const cam = cameraSegments.find((s) => atSec >= s.start && atSec < s.end);
    if (cam?.mode === "gaming_split") return 36;
    if (cam?.mode === "split_duo") return 50;
    if (cam?.mode === "blur_fill") return 28;
    return 24;
  };

  return (
    <>
      {effects.map((effect, index) => {
        const fromFrame = Math.max(0, Math.round(effect.at * fps));
        const sfxPath = "sfx" in effect ? effect.sfx : undefined;
        const sfxVolume = "sfxVolume" in effect ? effect.sfxVolume : 0.85;

        return (
          <React.Fragment key={`${effect.type}-${effect.at}-${index}`}>
            {sfxPath ? (
              <Sequence from={fromFrame} name={`SFX ${sfxPath}`}>
                <Audio src={resolveAssetSrc(sfxPath)} volume={sfxVolume} />
              </Sequence>
            ) : null}

            {effect.type === "meme_popup" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(8, Math.round(effect.duration * fps))}
                name={`Meme ${effect.asset}`}
              >
                <PopupVisual effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "chat_spotlight" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(10, Math.round(effect.duration * fps))}
                name={`Chat ${effect.author}`}
              >
                <ChatSpotlightOverlay effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "freeze_dramatic" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(10, Math.round(effect.duration * fps))}
                name={`Dramatic ${effect.label}`}
              >
                <DramaticBanner effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "flash_filter" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(4, Math.round(effect.duration * fps))}
                name={`Flash ${effect.variant}`}
              >
                <FlashOverlay effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "micro_title" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(8, Math.round(effect.duration * fps))}
                name={`MicroTitle ${effect.text.slice(0, 20)}`}
              >
                <MicroTitleOverlay
                  effect={effect}
                  defaultY={resolveMicroTitleY(effect.at)}
                />
              </Sequence>
            ) : null}

            {effect.type === "blackout_drop" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(4, Math.round(effect.duration * fps))}
                name="Blackout Drop"
              >
                <BlackoutDropOverlay effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "word_slam" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(6, Math.round(effect.duration * fps))}
                name={`WordSlam ${effect.text.slice(0, 20)}`}
              >
                <WordSlamOverlay effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "callout_pointer" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(8, Math.round(effect.duration * fps))}
                name={`Callout ${effect.label || "pointer"}`}
              >
                <CalloutPointerOverlay effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "motion_gag" ? (
              <>
                {effect.phase2Sfx ? (
                  <Sequence
                    from={fromFrame + Math.max(4, Math.round((effect.phase2At ?? 0.6) * fps))}
                    name={`MotionGag SFX2 ${effect.phase2Sfx}`}
                  >
                    <Audio
                      src={resolveAssetSrc(effect.phase2Sfx)}
                      volume={effect.phase2SfxVolume ?? 0.55}
                    />
                  </Sequence>
                ) : null}
                <Sequence
                  from={fromFrame}
                  durationInFrames={Math.max(12, Math.round(effect.duration * fps))}
                  name={`MotionGag ${effect.preset}`}
                >
                  <MotionGagOverlay effect={effect} />
                </Sequence>
              </>
            ) : null}

            {effect.type === "context_note" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(10, Math.round(effect.duration * fps))}
                name={`ContextNote ${effect.text.slice(0, 20)}`}
              >
                <ContextNoteOverlay effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "speaker_avatar" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(10, Math.round(effect.duration * fps))}
                name={`SpeakerAvatar ${effect.asset}`}
              >
                <SpeakerAvatarOverlay effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "speed_lines" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(8, Math.round(effect.duration * fps))}
                name="SpeedLines"
              >
                <SpeedLinesOverlay effect={effect} />
              </Sequence>
            ) : null}

            {effect.type === "hyperframes_overlay" ? (
              <Sequence
                from={fromFrame}
                durationInFrames={Math.max(8, Math.round(effect.duration * fps))}
                name={`HyperFrames ${effect.asset}`}
              >
                <HyperframesOverlay effect={effect} />
              </Sequence>
            ) : null}
          </React.Fragment>
        );
      })}
    </>
  );
};
