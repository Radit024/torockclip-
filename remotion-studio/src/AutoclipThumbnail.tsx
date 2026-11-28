import React from "react";
import { Video } from "@remotion/media";
import { loadFont } from "@remotion/google-fonts/Montserrat";
import { AbsoluteFill, CanvasImage, useVideoConfig } from "remotion";
import { resolveAssetSrc } from "./components/MemeOverlayLayer";
import type { AutoclipThumbnailProps, FacecamRect } from "./schema";

const { fontFamily } = loadFont("normal", {
  weights: ["800", "900"],
  subsets: ["latin"],
});

const { fontFamily: italicFontFamily } = loadFont("italic", {
  weights: ["800", "900"],
  subsets: ["latin"],
});

const ThumbCroppedRect: React.FC<{
  readonly src: string;
  readonly isImage: boolean;
  readonly trimFrames: number;
  readonly rect: FacecamRect;
  readonly containerWidth: number;
  readonly containerHeight: number;
  readonly zoom?: number;
  readonly filter?: string;
}> = ({
  src,
  isImage,
  trimFrames,
  rect,
  containerWidth,
  containerHeight,
  zoom = 1.06,
  filter,
}) => {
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
        filter,
      }}
    >
      {isImage ? (
        <CanvasImage
          src={src}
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
      ) : (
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
      )}
    </div>
  );
};

export const AutoclipThumbnail: React.FC<AutoclipThumbnailProps> = ({
  videoSrc,
  imageSrc,
  frameAtSeconds,
  mode,
  facecamRect,
  focusX,
  focusY,
  zoom,
  topFocusX,
  topFocusY,
  topZoom,
  bottomFocusX,
  bottomFocusY,
  bottomZoom,
  headline,
  subline,
  accentColor,
  glowColor,
  italic,
  textY,
  memeSticker,
}) => {
  const { fps: configFps } = useVideoConfig();
  const isImage = Boolean(imageSrc);
  const src = imageSrc
    ? resolveAssetSrc(imageSrc)
    : videoSrc
      ? resolveAssetSrc(videoSrc)
      : "";
  const trimFrames = Math.max(0, Math.round(frameAtSeconds * configFps));
  const enhanceFilter = "contrast(112%) saturate(118%) brightness(105%)";
  const defaultFacecam: FacecamRect = facecamRect ?? {
    x: 0.852,
    y: 0.44,
    w: 0.148,
    h: 0.198,
  };

  // Face-safe & TikTok 3:4 profile-grid safe vertical anchor:
  // - gaming_split -> 40% (right over split seam, inside 3:4 grid, clear of face & gameplay focal point)
  // - split_duo -> 50% (right across split seam, both faces completely clear)
  // - blur_fill -> 72% (cleanly in lower blur margin below 16:9 frame)
  // - closeup -> 71% (cleanly on chest below face/chin, inside 3:4 grid)
  const resolvedY =
    textY !== undefined
      ? textY
      : mode === "gaming_split"
        ? 40
        : mode === "split_duo"
          ? 50
          : mode === "blur_fill"
            ? 72
            : 71;

  const hasGlow = glowColor && glowColor !== "#000000";
  const headlineShadow = hasGlow
    ? `0 0 26px ${glowColor}, 0 8px 28px rgba(0,0,0,0.98)`
    : "0 8px 0 rgba(0,0,0,0.95), 0 14px 30px rgba(0,0,0,0.92)";

  return (
    <AbsoluteFill style={{ backgroundColor: "#0D0F14", overflow: "hidden" }}>
      {src ? (
        mode === "gaming_split" ? (
          <>
            {/* Top 38% (730px): Crisp facecam reaction (zero QR bleed) */}
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: 1080,
                height: 730,
                overflow: "hidden",
                borderBottom: "6px solid rgba(0,0,0,0.95)",
              }}
            >
              <ThumbCroppedRect
                src={src}
                isImage={isImage}
                trimFrames={trimFrames}
                rect={defaultFacecam}
                containerWidth={1080}
                containerHeight={730}
                zoom={topZoom}
                filter={enhanceFilter}
              />
            </div>

            {/* Bottom 62% (1190px): Peak GTA 6 gameplay action */}
            <div
              style={{
                position: "absolute",
                top: 730,
                left: 0,
                width: 1080,
                height: 1190,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  transformOrigin: `${Math.round(bottomFocusX * 100)}% ${Math.round(bottomFocusY * 100)}%`,
                  scale: `${bottomZoom}`,
                  filter: enhanceFilter,
                }}
              >
                {isImage ? (
                  <CanvasImage
                    src={src}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      objectPosition: `${Math.round(bottomFocusX * 100)}% ${Math.round(bottomFocusY * 100)}%`,
                    }}
                  />
                ) : (
                  <Video
                    src={src}
                    trimBefore={trimFrames}
                    muted
                    objectFit="cover"
                    style={{
                      width: "100%",
                      height: "100%",
                      objectPosition: `${Math.round(bottomFocusX * 100)}% ${Math.round(bottomFocusY * 100)}%`,
                    }}
                  />
                )}
              </div>
            </div>

            {/* Seam contrast band & subtle outer vignette so typography pops cleanly */}
            <AbsoluteFill
              style={{
                background:
                  "linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0) 20%, rgba(0,0,0,0.68) 38%, rgba(0,0,0,0.52) 47%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.34) 100%)",
                pointerEvents: "none",
              }}
            />
          </>
        ) : mode === "split_duo" ? (
          <>
            {/* Top half */}
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "50%",
                overflow: "hidden",
                borderBottom: "6px solid rgba(0,0,0,0.9)",
              }}
            >
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  transformOrigin: `${Math.round(topFocusX * 100)}% ${Math.round(topFocusY * 100)}%`,
                  scale: `${topZoom}`,
                  filter: enhanceFilter,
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
                    objectPosition: `${Math.round(topFocusX * 100)}% ${Math.round(topFocusY * 100)}%`,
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
                  transformOrigin: `${Math.round(bottomFocusX * 100)}% ${Math.round(bottomFocusY * 100)}%`,
                  scale: `${bottomZoom}`,
                  filter: enhanceFilter,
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
                    objectPosition: `${Math.round(bottomFocusX * 100)}% ${Math.round(bottomFocusY * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Subtle center seam contrast band so cover text pops without covering faces */}
            <AbsoluteFill
              style={{
                background:
                  "linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0.58) 50%, rgba(0,0,0,0) 66%, rgba(0,0,0,0.22) 100%)",
                pointerEvents: "none",
              }}
            />
          </>
        ) : mode === "blur_fill" ? (
          <>
            <AbsoluteFill
              style={{ filter: "blur(28px) brightness(0.5)", scale: "1.18" }}
            >
              <Video
                src={src}
                trimBefore={trimFrames}
                muted
                objectFit="cover"
                style={{ width: "100%", height: "100%" }}
              />
            </AbsoluteFill>
            <AbsoluteFill
              style={{ justifyContent: "center", alignItems: "center" }}
            >
              <div
                style={{
                  width: "100%",
                  aspectRatio: "16 / 9",
                  overflow: "hidden",
                  boxShadow: "0 20px 60px rgba(0,0,0,0.7)",
                  filter: enhanceFilter,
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
          </>
        ) : (
          <>
            <AbsoluteFill
              style={{
                transformOrigin: `${Math.round(focusX * 100)}% ${Math.round(focusY * 100)}%`,
                scale: `${zoom}`,
                filter: enhanceFilter,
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
                  objectPosition: `${Math.round(focusX * 100)}% ${Math.round(focusY * 100)}%`,
                }}
              />
            </AbsoluteFill>
            <AbsoluteFill
              style={{
                background:
                  "linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0) 50%, rgba(0,0,0,0.78) 100%)",
                pointerEvents: "none",
              }}
            />
          </>
        )
      ) : null}

      {/* Face-safe Cover Text Block */}
      <div
        style={{
          position: "absolute",
          top: `${resolvedY}%`,
          left: 64,
          right: 64,
          transform: "translateY(-50%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          pointerEvents: "none",
        }}
      >
        {subline.trim() ? (
          <div
            style={{
              marginBottom: 14,
              fontFamily: italic ? italicFontFamily : fontFamily,
              fontStyle: italic ? "italic" : "normal",
              fontWeight: 900,
              fontSize: 44,
              lineHeight: 1.12,
              color: "#FFFFFF",
              textAlign: "center",
              letterSpacing: "0.01em",
              textShadow: "0 5px 0 rgba(0,0,0,0.95), 0 10px 22px rgba(0,0,0,0.9)",
              WebkitTextStroke: "10px #000000",
              paintOrder: "stroke fill",
            }}
          >
            {subline.trim()}
          </div>
        ) : null}

        <div
          style={{
            fontFamily: italic ? italicFontFamily : fontFamily,
            fontStyle: italic ? "italic" : "normal",
            fontWeight: 900,
            fontSize: 84,
            lineHeight: 1.04,
            textAlign: "center",
            color: accentColor,
            textTransform: "uppercase",
            letterSpacing: "-0.015em",
            textShadow: headlineShadow,
            WebkitTextStroke: "16px #000000",
            paintOrder: "stroke fill",
            whiteSpace: "pre-line",
          }}
        >
          {headline.trim()}
        </div>
      </div>

      {/* Optional Meme Sticker inside TikTok 3:4 safe area (bottom-right, clear of faces & action) */}
      {memeSticker ? (
        <div
          style={{
            position: "absolute",
            bottom: 270,
            right: 44,
            width: 248,
            borderRadius: 20,
            overflow: "hidden",
            border: "5px solid rgba(255,255,255,0.92)",
            boxShadow: "0 18px 44px rgba(0,0,0,0.8)",
            transform: "rotate(-5deg)",
            pointerEvents: "none",
          }}
        >
          <CanvasImage
            src={resolveAssetSrc(memeSticker)}
            style={{ width: "100%", height: "auto", display: "block" }}
          />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
