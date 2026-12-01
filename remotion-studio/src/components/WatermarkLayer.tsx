import React from "react";
import {
  Easing,
  Img,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { resolveAssetSrc } from "./MemeOverlayLayer";

type Waypoint = {
  readonly x: number;
  readonly y: number;
};

// Safe-zone waypoints for 1080x1920 vertical clips:
// Clear of TikTok/Reels top tabs (Y < 160), bottom captions (Y > 1400),
// right action bar (X > 860 at mid-lower Y), and center subtitle/face zone (Y 44%-56%).
const WAYPOINTS_VERTICAL: readonly Waypoint[] = [
  { x: 56, y: 195 }, // Top-left safe
  { x: 690, y: 345 }, // Upper-center-right (anti-crop interior)
  { x: 56, y: 1150 }, // Mid-lower-left (below split subtitle, above bottom UI)
  { x: 255, y: 325 }, // Upper-center-left (anti-crop interior)
  { x: 875, y: 195 }, // Top-right safe
  { x: 645, y: 1210 }, // Mid-lower-center-right (clear of right buttons & bottom UI)
];

// Safe-zone waypoints for 1920x1080 horizontal clips
const WAYPOINTS_HORIZONTAL: readonly Waypoint[] = [
  { x: 64, y: 56 },
  { x: 1340, y: 145 },
  { x: 64, y: 890 },
  { x: 1710, y: 56 },
  { x: 520, y: 155 },
];

const hashSeed = (str: string): number => {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
};

export const WatermarkLayer: React.FC<{
  readonly imageSrc?: string;
  readonly textFallback?: string;
  readonly mode?: "anti_reupload" | "corner_tl" | "corner_tr" | "off";
  readonly opacity?: number;
  readonly size?: number;
  readonly intervalSeconds?: number;
  readonly seed?: string;
}> = ({
  imageSrc = "assets/branding/watermark_color.png",
  textFallback = "",
  mode = "off",
  opacity = 0.38,
  size = 116,
  intervalSeconds = 13,
  seed = "",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  if (mode === "off") {
    return null;
  }

  const trimmedImg = imageSrc.trim();
  const trimmedText = textFallback.trim();
  if (!trimmedImg && !trimmedText) {
    return null;
  }

  const isHorizontal = width > height;
  const displayHeight = isHorizontal ? Math.round(size * 0.8) : size;
  const t = frame / fps;

  let posX = 56;
  let posY = isHorizontal ? 56 : 195;
  let localAlpha = 1;

  if (mode === "corner_tl") {
    posX = isHorizontal ? 64 : 56;
    posY = isHorizontal ? 56 : 195;
  } else if (mode === "corner_tr") {
    posX = isHorizontal ? width - displayHeight - 84 : width - displayHeight - 76;
    posY = isHorizontal ? 56 : 195;
  } else {
    // Anti-reupload periodic waypoint cycling with smooth fade transitions
    const points = isHorizontal ? WAYPOINTS_HORIZONTAL : WAYPOINTS_VERTICAL;
    const slotDuration = Math.max(4, intervalSeconds);
    const offset = seed ? hashSeed(seed) % points.length : 0;
    const slotIndex = Math.floor(t / slotDuration);
    const localTime = t - slotIndex * slotDuration;
    const wp = points[(slotIndex + offset) % points.length];

    // Gentle vertical micro-float so the mascot feels organic without distracting
    const floatY = Math.sin(t * 1.15) * 4;
    posX = wp.x;
    posY = wp.y + floatY;

    const fadeDur = Math.min(0.65, slotDuration * 0.18);
    if (localTime < fadeDur) {
      localAlpha = interpolate(localTime, [0, fadeDur], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.cubic),
      });
    } else if (localTime > slotDuration - fadeDur) {
      localAlpha = interpolate(
        localTime,
        [slotDuration - fadeDur, slotDuration],
        [1, 0],
        {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.in(Easing.cubic),
        },
      );
    }
  }

  const finalOpacity = Math.max(0, Math.min(1, opacity * localAlpha));
  if (finalOpacity <= 0.004) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        left: posX,
        top: posY,
        opacity: finalOpacity,
        pointerEvents: "none",
        zIndex: 14,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
      }}
    >
      {trimmedImg ? (
        <Img
          src={resolveAssetSrc(trimmedImg)}
          style={{
            height: displayHeight,
            width: "auto",
            display: "block",
            filter: "drop-shadow(0 0 4px rgba(255,255,255,0.45)) drop-shadow(0 2px 6px rgba(0,0,0,0.45))",
          }}
        />
      ) : null}
      {trimmedText ? (
        <div
          style={{
            color: "rgba(255,255,255,0.95)",
            fontFamily: "sans-serif",
            fontWeight: 700,
            fontSize: 24,
            letterSpacing: 0.4,
            textShadow: "0 2px 8px rgba(0,0,0,0.85)",
          }}
        >
          {trimmedText}
        </div>
      ) : null}
    </div>
  );
};
