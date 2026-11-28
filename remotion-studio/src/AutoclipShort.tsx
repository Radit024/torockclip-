import React from "react";
import { Audio, Video } from "@remotion/media";
import { noise2D } from "@remotion/noise";
import {
  AbsoluteFill,
  type CalculateMetadataFunction,
  Easing,
  interpolate,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { DynamicCaptions } from "./components/DynamicCaptions";
import { HookBanner } from "./components/HookBanner";
import { MemeOverlayLayer, resolveAssetSrc } from "./components/MemeOverlayLayer";
import type {
  AutoclipShortProps,
  BgmTrack,
  CameraSegment,
  FacecamRect,
  MemeEffect,
} from "./schema";

export const calculateAutoclipMetadata: CalculateMetadataFunction<
  AutoclipShortProps
> = ({ props }) => {
  const fps = props.fps || 30;
  const durationInFrames = Math.max(
    fps,
    Math.ceil((props.durationInSeconds || 8) * fps),
  );
  const isHorizontal = props.aspect === "16:9";
  return {
    fps,
    durationInFrames,
    width: isHorizontal ? 1920 : 1080,
    height: isHorizontal ? 1080 : 1920,
  };
};

const CctvOverlay: React.FC = () => (
  <AbsoluteFill
    style={{
      pointerEvents: "none",
      background:
        "repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 2px, transparent 2px, transparent 6px), radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(0,0,0,0.68) 100%)",
      zIndex: 8,
    }}
  />
);

const CroppedRectVideo: React.FC<{
  readonly src: string;
  readonly trimFrames: number;
  readonly rect: FacecamRect;
  readonly containerWidth: number;
  readonly containerHeight: number;
  readonly zoom?: number;
}> = ({ src, trimFrames, rect, containerWidth, containerHeight, zoom = 1.04 }) => {
  // Assume 16:9 source video (1920x1080 logical coordinate space)
  const srcW = 1920;
  const srcH = 1080;
  const rx = rect.x * srcW;
  const ry = rect.y * srcH;
  const rw = Math.max(1, rect.w * srcW);
  const rh = Math.max(1, rect.h * srcH);
  const scale = Math.max(containerWidth / rw, containerHeight / rh) * zoom;
  const vidW = srcW * scale;
  const vidH = srcH * scale;
  const cx = (rx + rw / 2) * scale;
  const cy = (ry + rh / 2) * scale;
  const left = containerWidth / 2 - cx;
  const top = containerHeight / 2 - cy;

  return (
    <div
      style={{
        position: "relative",
        width: containerWidth,
        height: containerHeight,
        overflow: "hidden",
      }}
    >
      <Video
        src={src}
        trimBefore={trimFrames}
        muted
        style={{
          position: "absolute",
          left,
          top,
          width: vidW,
          height: vidH,
          maxWidth: "none",
          maxHeight: "none",
        }}
      />
    </div>
  );
};

const BaseVideoLayer: React.FC<{
  readonly videoSrc: string;
  readonly trimBeforeSeconds: number;
  readonly focusX: number;
  readonly facecamRect?: FacecamRect;
  readonly cameraSegments: CameraSegment[];
  readonly effects: MemeEffect[];
}> = ({
  videoSrc,
  trimBeforeSeconds,
  focusX,
  facecamRect,
  cameraSegments,
  effects,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  // Find active camera segment if any
  const activeCam = cameraSegments.find((seg) => t >= seg.start && t < seg.end);
  const mode = activeCam?.mode ?? "closeup";

  // Subtle snappy cut-in zoom feel at segment start (like Premiere ease-out keyframes)
  let cutInScale = 1;
  if (activeCam) {
    const segFrame = Math.max(0, frame - Math.round(activeCam.start * fps));
    cutInScale = interpolate(segFrame, [0, 6], [1.05, 1.0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    });
  }

  let zoomScale = (activeCam?.zoom ?? 1.0) * cutInScale;
  let shakeX = 0;
  let shakeY = 0;
  const cssFilters: string[] = [];

  if (activeCam?.filter === "bw") {
    cssFilters.push("grayscale(100%)", "contrast(118%)");
  } else if (activeCam?.filter === "bw_cctv") {
    cssFilters.push("grayscale(100%)", "contrast(138%)", "brightness(92%)");
  } else if (activeCam?.filter === "warm") {
    cssFilters.push("saturate(118%)", "contrast(106%)");
  }
  if (activeCam?.blurBg) {
    cssFilters.push("blur(10px)");
  }

  for (const effect of effects) {
    if (effect.type === "zoom_punch") {
      if (t >= effect.at && t <= effect.at + effect.duration) {
        const local = (t - effect.at) / effect.duration;
        const punch =
          local < 0.25
            ? interpolate(local, [0, 0.25], [1, effect.scale], {
                easing: Easing.bezier(0.16, 1, 0.3, 1),
              })
            : interpolate(local, [0.25, 1], [effect.scale, 1], {
                easing: Easing.bezier(0.25, 1, 0.5, 1),
              });
        zoomScale = Math.max(zoomScale, (activeCam?.zoom ?? 1.0) * punch);
      }
    } else if (effect.type === "shake") {
      if (t >= effect.at && t <= effect.at + effect.duration) {
        const decay = 1 - (t - effect.at) / effect.duration;
        const amp = effect.intensity * decay;
        shakeX += noise2D("shake-x", frame * 0.7, 0) * amp;
        shakeY += noise2D("shake-y", 0, frame * 0.7) * amp;
      }
    } else if (effect.type === "freeze_dramatic") {
      if (t >= effect.at && t <= effect.at + effect.duration) {
        const progress = (t - effect.at) / effect.duration;
        zoomScale = Math.max(zoomScale, 1 + 0.08 * progress);
        cssFilters.push("grayscale(100%)", "contrast(120%)");
      }
    } else if (effect.type === "flash_filter") {
      if (t >= effect.at && t <= effect.at + effect.duration) {
        if (effect.variant === "deep_fry") {
          cssFilters.push("contrast(220%)", "saturate(320%)");
        } else if (effect.variant === "invert") {
          cssFilters.push("invert(100%)");
        } else if (effect.variant === "bw") {
          cssFilters.push("grayscale(100%)", "contrast(135%)");
        }
      }
    }
  }

  if (!videoSrc) {
    return (
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(160deg, #151822 0%, #1F2436 52%, #11131A 100%)",
          justifyContent: "center",
          alignItems: "center",
          color: "#9AA3B8",
          fontFamily: "sans-serif",
          fontSize: 32,
          textAlign: "center",
          padding: 64,
        }}
      >
        <div>Autoclip Remotion Studio Ready</div>
      </AbsoluteFill>
    );
  }

  const src = resolveAssetSrc(videoSrc);
  const trimFrames = Math.max(0, Math.round(trimBeforeSeconds * fps));
  const filterStr = cssFilters.join(" ") || undefined;

  // Render dedicated primary clip audio ONCE so dynamic layout switches never glitch audio
  const clipAudio = <Audio src={src} trimBefore={trimFrames} volume={1.0} />;

  const defaultFacecam: FacecamRect = facecamRect ?? {
    x: 0.852,
    y: 0.44,
    w: 0.148,
    h: 0.198,
  };

  if (mode === "gaming_split" && activeCam) {
    const topH = 692; // 36% of 1920
    const botH = 1920 - topH; // 1228px (64% of 1920)
    return (
      <AbsoluteFill
        style={{
          overflow: "hidden",
          translate: `${shakeX}px ${shakeY}px`,
          filter: filterStr,
        }}
      >
        {clipAudio}
        {/* Top panel: crisp cropped facecam (zero QR bleed) */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1080,
            height: topH,
            overflow: "hidden",
            borderBottom: "5px solid rgba(0,0,0,0.92)",
          }}
        >
          <CroppedRectVideo
            src={src}
            trimFrames={trimFrames}
            rect={defaultFacecam}
            containerWidth={1080}
            containerHeight={topH}
            zoom={activeCam.topZoom * cutInScale}
          />
        </div>

        {/* Bottom panel: GTA 6 gameplay centered on action (cropping right-side facecam/QR) */}
        <div
          style={{
            position: "absolute",
            top: topH,
            left: 0,
            width: 1080,
            height: botH,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              transformOrigin: `${Math.round(activeCam.bottomFocusX * 100)}% ${Math.round(activeCam.bottomFocusY * 100)}%`,
              scale: `${activeCam.bottomZoom * cutInScale}`,
            }}
          >
            <Video
              src={src}
              trimBefore={trimFrames}
              muted
              objectFit="cover"
              style={{
                width: "100%",
                height: "100%",
                objectPosition: `${Math.round(activeCam.bottomFocusX * 100)}% ${Math.round(activeCam.bottomFocusY * 100)}%`,
              }}
            />
          </div>
        </div>
        {activeCam.filter === "bw_cctv" ? <CctvOverlay /> : null}
      </AbsoluteFill>
    );
  }

  if (mode === "facecam_closeup" && activeCam) {
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {clipAudio}
        {/* Blurred gameplay backdrop */}
        <AbsoluteFill style={{ filter: "blur(26px) brightness(0.42)", scale: "1.18" }}>
          <Video
            src={src}
            trimBefore={trimFrames}
            muted
            objectFit="cover"
            style={{ width: "100%", height: "100%" }}
          />
        </AbsoluteFill>
        {/* Crisp centered zoomed facecam reaction card */}
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            translate: `${shakeX}px ${shakeY}px`,
            scale: `${zoomScale}`,
            filter: filterStr,
          }}
        >
          <div
            style={{
              width: 1040,
              height: 780,
              borderRadius: 28,
              overflow: "hidden",
              border: "5px solid rgba(255,255,255,0.22)",
              boxShadow: "0 26px 70px rgba(0,0,0,0.8)",
            }}
          >
            <CroppedRectVideo
              src={src}
              trimFrames={trimFrames}
              rect={defaultFacecam}
              containerWidth={1040}
              containerHeight={780}
              zoom={1.06}
            />
          </div>
        </AbsoluteFill>
        {activeCam.filter === "bw_cctv" ? <CctvOverlay /> : null}
      </AbsoluteFill>
    );
  }

  if (mode === "blur_fill") {
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {clipAudio}
        {/* Blurred enlarged background */}
        <AbsoluteFill
          style={{
            filter: "blur(28px) brightness(0.55)",
            scale: "1.18",
          }}
        >
          <Video
            src={src}
            trimBefore={trimFrames}
            muted
            objectFit="cover"
            style={{ width: "100%", height: "100%" }}
          />
        </AbsoluteFill>

        {/* Sharp centered 16:9 foreground */}
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            translate: `${shakeX}px ${shakeY}px`,
            scale: `${zoomScale}`,
            filter: filterStr,
          }}
        >
          <div
            style={{
              width: "100%",
              aspectRatio: "16 / 9",
              overflow: "hidden",
              boxShadow: "0 20px 60px rgba(0,0,0,0.65)",
            }}
          >
            <Video
              src={src}
              trimBefore={trimFrames}
              muted
              objectFit="cover"
              style={{ width: "100%", height: "100%" }}
            />
          </div>
        </AbsoluteFill>
        {activeCam?.filter === "bw_cctv" ? <CctvOverlay /> : null}
      </AbsoluteFill>
    );
  }

  if (mode === "split_duo" && activeCam) {
    return (
      <AbsoluteFill
        style={{
          overflow: "hidden",
          translate: `${shakeX}px ${shakeY}px`,
          filter: filterStr,
        }}
      >
        {clipAudio}
        {/* Top half */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "50%",
            overflow: "hidden",
            borderBottom: "4px solid rgba(0,0,0,0.85)",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              transformOrigin: `${Math.round(activeCam.topFocusX * 100)}% ${Math.round(activeCam.topFocusY * 100)}%`,
              scale: `${activeCam.topZoom * cutInScale}`,
            }}
          >
            <Video
              src={src}
              trimBefore={trimFrames}
              muted
              objectFit="cover"
              style={{
                width: "100%",
                height: "100%",
                objectPosition: `${Math.round(activeCam.topFocusX * 100)}% ${Math.round(activeCam.topFocusY * 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Bottom half */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            width: "100%",
            height: "50%",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              transformOrigin: `${Math.round(activeCam.bottomFocusX * 100)}% ${Math.round(activeCam.bottomFocusY * 100)}%`,
              scale: `${activeCam.bottomZoom * cutInScale}`,
            }}
          >
            <Video
              src={src}
              trimBefore={trimFrames}
              muted
              objectFit="cover"
              style={{
                width: "100%",
                height: "100%",
                objectPosition: `${Math.round(activeCam.bottomFocusX * 100)}% ${Math.round(activeCam.bottomFocusY * 100)}%`,
              }}
            />
          </div>
        </div>
        {activeCam.filter === "bw_cctv" ? <CctvOverlay /> : null}
      </AbsoluteFill>
    );
  }

  // Default: closeup crop
  const fx = activeCam?.focusX ?? focusX;
  const fy = activeCam?.focusY ?? 0.5;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {clipAudio}
      <AbsoluteFill
        style={{
          scale: `${zoomScale}`,
          translate: `${shakeX}px ${shakeY}px`,
          filter: filterStr,
        }}
      >
        <Video
          src={src}
          trimBefore={trimFrames}
          muted
          objectFit="cover"
          style={{
            width: "100%",
            height: "100%",
            objectPosition: `${Math.round(fx * 100)}% ${Math.round(fy * 100)}%`,
          }}
        />
      </AbsoluteFill>
      {activeCam?.showFacecamPip ? (
        <div
          style={{
            position: "absolute",
            top: 120,
            right: 44,
            width: 260,
            height: 260,
            borderRadius: "50%",
            overflow: "hidden",
            border: "6px solid rgba(255,255,255,0.92)",
            boxShadow: "0 14px 36px rgba(0,0,0,0.75)",
            zIndex: 12,
          }}
        >
          <CroppedRectVideo
            src={src}
            trimFrames={trimFrames}
            rect={defaultFacecam}
            containerWidth={260}
            containerHeight={260}
            zoom={1.12}
          />
        </div>
      ) : null}
      {activeCam?.filter === "bw_cctv" ? <CctvOverlay /> : null}
    </AbsoluteFill>
  );
};

const BgmLayer: React.FC<{ readonly tracks: BgmTrack[] }> = ({ tracks }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {tracks.map((track, i) => {
        const from = Math.max(0, Math.round(track.start * fps));
        const dur = Math.max(1, Math.round((track.end - track.start) * fps));
        return (
          <Sequence
            key={`bgm-${i}-${track.start}`}
            from={from}
            durationInFrames={dur}
            name={`BGM ${track.src}`}
          >
            <Audio
              src={resolveAssetSrc(track.src)}
              volume={track.volume}
              loop={track.loop}
            />
          </Sequence>
        );
      })}
    </>
  );
};

const ProgressBar: React.FC<{ readonly accentColor: string }> = ({
  accentColor,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const pct = Math.min(
    100,
    Math.max(0, (frame / Math.max(1, durationInFrames - 1)) * 100),
  );

  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 10,
        backgroundColor: "rgba(255,255,255,0.18)",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: "100%",
          backgroundColor: accentColor,
        }}
      />
    </div>
  );
};

export const AutoclipShort: React.FC<AutoclipShortProps> = ({
  videoSrc,
  trimBeforeSeconds,
  focusX,
  hook,
  hookDurationSeconds,
  accentColor,
  uppercase,
  captionStyle,
  captionPosition,
  speakerStyles,
  showProgressBar,
  watermark,
  facecamRect,
  cameraSegments,
  bgmTracks,
  captions,
  effects,
}) => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#0D0F14", overflow: "hidden" }}>
      <BaseVideoLayer
        videoSrc={videoSrc}
        trimBeforeSeconds={trimBeforeSeconds}
        focusX={focusX}
        facecamRect={facecamRect}
        cameraSegments={cameraSegments}
        effects={effects}
      />

      <BgmLayer tracks={bgmTracks} />

      <MemeOverlayLayer effects={effects} />

      <HookBanner
        text={hook}
        accentColor={accentColor}
        durationInSeconds={hookDurationSeconds}
      />

      <DynamicCaptions
        captions={captions}
        accentColor={accentColor}
        uppercase={uppercase}
        position={captionPosition}
        captionStyle={captionStyle}
        speakerStyles={speakerStyles}
        cameraSegments={cameraSegments}
      />

      {watermark.trim() ? (
        <div
          style={{
            position: "absolute",
            top: 44,
            right: 44,
            color: "rgba(255,255,255,0.85)",
            fontFamily: "sans-serif",
            fontWeight: 700,
            fontSize: 28,
            textShadow: "0 2px 8px rgba(0,0,0,0.85)",
          }}
        >
          {watermark.trim()}
        </div>
      ) : null}

      {showProgressBar ? <ProgressBar accentColor={accentColor} /> : null}
    </AbsoluteFill>
  );
};
