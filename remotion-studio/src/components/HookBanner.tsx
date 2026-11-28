import React from "react";
import { loadFont } from "@remotion/google-fonts/Montserrat";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

const { fontFamily } = loadFont("normal", {
  weights: ["900"],
  subsets: ["latin"],
});

type HookBannerProps = {
  readonly text: string;
  readonly accentColor: string;
  readonly durationInSeconds: number;
};

export const HookBanner: React.FC<HookBannerProps> = ({
  text,
  accentColor,
  durationInSeconds,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  if (!text.trim() || durationInSeconds <= 0) return null;

  const totalFrames = Math.max(15, Math.round(durationInSeconds * fps));
  if (frame > totalFrames) return null;

  const enterProgress = interpolate(frame, [0, 10], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 14, stiffness: 220 }),
  });

  const exitProgress = interpolate(
    frame,
    [Math.max(10, totalFrames - 8), totalFrames],
    [1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.4, 0, 1, 1),
    },
  );

  const isVertical = height > width;
  const opacity = Math.min(enterProgress, exitProgress);
  const translateY = interpolate(enterProgress, [0, 1], [-36, 0]);
  const scale = interpolate(enterProgress, [0, 1], [0.88, 1]);

  return (
    <div
      style={{
        position: "absolute",
        top: isVertical ? 230 : 64,
        left: isVertical ? 72 : 160,
        right: isVertical ? 72 : 160,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          fontFamily,
          fontWeight: 900,
          fontSize: isVertical ? 48 : 40,
          lineHeight: 1.18,
          textAlign: "center",
          color: "#111111",
          backgroundColor: accentColor,
          padding: isVertical ? "18px 28px" : "14px 24px",
          borderRadius: 18,
          boxShadow: "0 14px 32px rgba(0,0,0,0.45)",
          border: "4px solid #111111",
          opacity,
          translate: `0px ${translateY}px`,
          scale: `${scale}`,
        }}
      >
        {text.trim()}
      </div>
    </div>
  );
};
