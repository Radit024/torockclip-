import React from "react";
import { Video } from "@remotion/media";
import { loadFont as loadNunito } from "@remotion/google-fonts/Nunito";
import {
  AbsoluteFill,
  CanvasImage,
  Easing,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { MemeEffect } from "../schema";

const { fontFamily: comicFont } = loadNunito("normal", {
  weights: ["800", "900"],
  subsets: ["latin"],
});

const resolveAsset = (asset: string): string => {
  if (
    asset.startsWith("http://") ||
    asset.startsWith("https://") ||
    asset.startsWith("data:")
  ) {
    return asset;
  }
  return staticFile(asset.replace(/^\/+/, ""));
};

export const ContextNoteOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "context_note" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const totalFrames = Math.max(10, Math.round(effect.duration * fps));

  const enterScale = interpolate(frame, [0, 7], [0.84, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 14, stiffness: 280 }),
  });
  const enterY = interpolate(frame, [0, 7], [-18, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const opacity = interpolate(
    frame,
    [0, 5, Math.max(6, totalFrames - 6), totalFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const yPct =
    effect.yPercent !== undefined
      ? effect.yPercent
      : effect.position === "top"
        ? 6.2
        : effect.position === "seam"
          ? 39
          : 78;

  return (
    <div
      style={{
        position: "absolute",
        top: `${yPct}%`,
        left: 64,
        right: 64,
        transform: `translateY(${enterY}px) scale(${enterScale})`,
        opacity,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 28,
      }}
    >
      <div
        style={{
          fontFamily: comicFont,
          fontWeight: 900,
          fontStyle: "italic",
          fontSize: effect.fontSize ?? 34,
          lineHeight: 1.2,
          textAlign: "center",
          color: effect.color ?? "#FFFFFF",
          WebkitTextStroke: `8px ${effect.strokeColor ?? "#1E293B"}`,
          paintOrder: "stroke fill",
          filter: "drop-shadow(0 5px 12px rgba(0,0,0,0.55))",
        }}
      >
        {effect.text}
      </div>
    </div>
  );
};

export const SpeakerAvatarOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "speaker_avatar" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const totalFrames = Math.max(10, Math.round(effect.duration * fps));
  const size = effect.size ?? 146;

  const enterScale = interpolate(frame, [0, 8], [0.18, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 11, stiffness: 280 }),
  });
  const enterY = interpolate(frame, [0, 8], [48, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const exitScale = interpolate(
    frame,
    [Math.max(8, totalFrames - 5), totalFrames],
    [1, 0.25],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const exitOpacity = interpolate(
    frame,
    [Math.max(8, totalFrames - 5), totalFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const bobDeg = effect.bob !== false ? Math.sin(frame * 0.22) * 3.2 : 0;
  const xPct =
    effect.xPercent !== undefined
      ? effect.xPercent
      : effect.side === "right"
        ? 79
        : effect.side === "left"
          ? 21
          : 50;
  const yPct = effect.yPercent ?? 29;
  const glow = effect.glowColor ?? "#E64980";

  return (
    <div
      style={{
        position: "absolute",
        top: `${yPct}%`,
        left: `${xPct}%`,
        width: size,
        height: size,
        transform: `translate(-50%, -50%) translateY(${enterY}px) scale(${enterScale * exitScale}) rotate(${bobDeg}deg)`,
        opacity: exitOpacity,
        borderRadius: "50%",
        border: "8px solid #FFFFFF",
        overflow: "hidden",
        boxShadow: `0 10px 26px ${glow}88, 0 6px 18px rgba(0,0,0,0.45)`,
        backgroundColor: "#1E293B",
        pointerEvents: "none",
        zIndex: 29,
      }}
    >
      <CanvasImage
        src={resolveAsset(effect.asset)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
        }}
      />
    </div>
  );
};

export const SpeedLinesOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "speed_lines" }>;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const totalFrames = Math.max(8, Math.round(effect.duration * fps));

  const opacity =
    interpolate(
      frame,
      [0, 5, Math.max(6, totalFrames - 6), totalFrames],
      [0, 1, 1, 0],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
    ) * (effect.opacity ?? 0.7);

  const pulseScale = 1.0 + Math.sin(frame * 0.65) * 0.04;
  const rotDeg = Math.sin(frame * 0.45) * 2.4;
  const stroke = effect.color ?? "#FFFFFF";

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        zIndex: 18,
        opacity,
        transform: `scale(${pulseScale}) rotate(${rotDeg}deg)`,
      }}
    >
      <svg width="1080" height="1920" viewBox="0 0 1080 1920" fill="none">
        <g stroke={stroke} strokeLinecap="round" opacity="0.65">
          <line x1="0" y1="0" x2="290" y2="580" strokeWidth="14" />
          <line x1="160" y1="0" x2="360" y2="490" strokeWidth="8" />
          <line x1="360" y1="0" x2="450" y2="420" strokeWidth="10" />
          <line x1="720" y1="0" x2="630" y2="420" strokeWidth="10" />
          <line x1="920" y1="0" x2="720" y2="490" strokeWidth="8" />
          <line x1="1080" y1="0" x2="790" y2="580" strokeWidth="14" />
          <line x1="0" y1="620" x2="260" y2="820" strokeWidth="10" />
          <line x1="1080" y1="620" x2="820" y2="820" strokeWidth="10" />
          <line x1="0" y1="1320" x2="270" y2="1140" strokeWidth="12" />
          <line x1="1080" y1="1320" x2="810" y2="1140" strokeWidth="12" />
          <line x1="0" y1="1920" x2="300" y2="1360" strokeWidth="16" />
          <line x1="220" y1="1920" x2="400" y2="1460" strokeWidth="8" />
          <line x1="860" y1="1920" x2="680" y2="1460" strokeWidth="8" />
          <line x1="1080" y1="1920" x2="780" y2="1360" strokeWidth="16" />
        </g>
      </svg>
    </AbsoluteFill>
  );
};

export const HyperframesOverlay: React.FC<{
  readonly effect: Extract<MemeEffect, { type: "hyperframes_overlay" }>;
}> = ({ effect }) => {
  const src = resolveAsset(effect.asset);
  const w = effect.width ?? 1080;
  const isFull = w >= 1060 && (effect.xPercent ?? 50) === 50 && (effect.yPercent ?? 50) === 50;

  if (isFull) {
    return (
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          zIndex: 23,
          opacity: effect.opacity ?? 1,
        }}
      >
        <Video
          src={src}
          muted={effect.muted !== false}
          volume={effect.volume ?? 0.8}
          objectFit="contain"
          style={{ width: "100%", height: "100%" }}
        />
      </AbsoluteFill>
    );
  }

  return (
    <div
      style={{
        position: "absolute",
        top: `${effect.yPercent ?? 50}%`,
        left: `${effect.xPercent ?? 50}%`,
        width: w,
        transform: "translate(-50%, -50%)",
        opacity: effect.opacity ?? 1,
        pointerEvents: "none",
        zIndex: 23,
      }}
    >
      <Video
        src={src}
        muted={effect.muted !== false}
        volume={effect.volume ?? 0.8}
        objectFit="contain"
        style={{ width: "100%", height: "auto", display: "block" }}
      />
    </div>
  );
};
