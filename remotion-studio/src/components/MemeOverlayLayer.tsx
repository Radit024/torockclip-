import React from "react";
import { Audio, Video } from "@remotion/media";
import { loadFont } from "@remotion/google-fonts/Montserrat";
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
import type { MemeEffect } from "../schema";

const { fontFamily } = loadFont("normal", {
  weights: ["700", "800", "900"],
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

  if (effect.position === "fullscreen") {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: "rgba(0,0,0,0.88)",
          justifyContent: "center",
          alignItems: "center",
          opacity: exitOpacity,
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
    effect.position === "top-left"
      ? { top: 260, left: 48 }
      : effect.position === "top-right"
        ? { top: 260, right: 48 }
        : effect.position === "bottom-left"
          ? { bottom: 520, left: 48 }
          : effect.position === "bottom-right"
            ? { bottom: 520, right: 48 }
            : {
                top: "53%",
                left: "50%",
                transform: "translate(-50%, -50%)",
              };

  return (
    <div
      style={{
        position: "absolute",
        ...posStyle,
        width: effect.size,
        maxHeight: effect.size,
        borderRadius: 22,
        border: "4px solid rgba(255,255,255,0.22)",
        overflow: "hidden",
        boxShadow: "0 20px 52px rgba(0,0,0,0.68)",
        scale: `${enterScale}`,
        opacity: exitOpacity,
        zIndex: 22,
      }}
    >
      {effect.mediaType === "video" ? (
        <Video
          src={src}
          muted={effect.muted}
          volume={effect.volume}
          objectFit="cover"
          style={{ width: "100%", height: "100%" }}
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

type MemeOverlayLayerProps = {
  readonly effects: MemeEffect[];
};

export const MemeOverlayLayer: React.FC<MemeOverlayLayerProps> = ({
  effects,
}) => {
  const { fps } = useVideoConfig();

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
          </React.Fragment>
        );
      })}
    </>
  );
};
