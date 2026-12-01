import { Composition, Still } from "remotion";
import { AutoclipShort, calculateAutoclipMetadata } from "./AutoclipShort";
import { AutoclipThumbnail } from "./AutoclipThumbnail";
import { AutoclipShortSchema, AutoclipThumbnailSchema } from "./schema";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="AutoclipShort"
        component={AutoclipShort}
        schema={AutoclipShortSchema}
        calculateMetadata={calculateAutoclipMetadata}
        durationInFrames={240}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          title: "Autoclip Preview",
          videoSrc: "",
          durationInSeconds: 8,
          fps: 30,
          aspect: "9:16",
          trimBeforeSeconds: 0,
          focusX: 0.5,
          hook: "MOMEN PALING PECAH DI LIVE HARI INI!",
          hookDurationSeconds: 3.2,
          microTitle: "",
          microTitleDurationSeconds: 2.0,
          accentColor: "#FFD43B",
          uppercase: true,
          captionStyle: "classic",
          captionPosition: "bottom",
          captionWordsPerLine: 1,
          speakerStyles: {},
          showProgressBar: true,
          watermark: "",
          watermarkImage: "assets/branding/watermark_color.png",
          watermarkMode: "off",
          watermarkOpacity: 0.38,
          watermarkSize: 116,
          watermarkIntervalSeconds: 13,
          cameraSegments: [],
          bgmTracks: [],
          captions: [
            { text: "Baru", startMs: 400, endMs: 750, timestampMs: 575, confidence: null },
            { text: "masuk", startMs: 750, endMs: 1150, timestampMs: 950, confidence: null },
            { text: "langsung", startMs: 1150, endMs: 1650, timestampMs: 1400, confidence: null },
            { text: "roasting", startMs: 1650, endMs: 2250, timestampMs: 1950, confidence: null },
            { text: "sofa", startMs: 2250, endMs: 2700, timestampMs: 2475, confidence: null },
            { text: "nyeblos!", startMs: 2700, endMs: 3400, timestampMs: 3050, confidence: null },
          ],
          effects: [
            { type: "zoom_punch", at: 2.2, duration: 0.45, scale: 1.24, sfxVolume: 0.85 },
            { type: "shake", at: 3.5, duration: 0.45, intensity: 16, sfxVolume: 0.85 },
          ],
        }}
      />
      <Still
        id="AutoclipThumbnail"
        component={AutoclipThumbnail}
        schema={AutoclipThumbnailSchema}
        width={1080}
        height={1920}
        defaultProps={{
          videoSrc: "",
          frameAtSeconds: 1,
          fps: 30,
          mode: "closeup",
          focusX: 0.5,
          focusY: 0.5,
          zoom: 1.12,
          topFocusX: 0.5,
          topFocusY: 0.5,
          topZoom: 2.0,
          bottomFocusX: 0.75,
          bottomFocusY: 0.54,
          bottomZoom: 2.0,
          bottomFit: "cover",
          splitOrder: "face_top",
          headline: "MOMEN PALING PECAH!",
          subline: "Highlight Live Hari Ini",
          accentColor: "#FFD43B",
          glowColor: "#000000",
          italic: false,
        }}
      />
    </>
  );
};
