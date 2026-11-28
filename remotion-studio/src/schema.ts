import { z } from "zod";

export const CaptionItemSchema = z.object({
  text: z.string(),
  startMs: z.number(),
  endMs: z.number(),
  timestampMs: z.number().nullable().default(null),
  confidence: z.number().nullable().default(null),
  speaker: z.string().optional(),
});

export const SpeakerStyleSchema = z.object({
  fill: z.string().default("#FFFFFF"),
  stroke: z.string().default("#000000"),
  glow: z.string().default("rgba(0,0,0,0.85)"),
  italic: z.boolean().optional(),
});

export const FacecamRectSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().positive().max(1),
  h: z.number().positive().max(1),
});

export const CameraSegmentSchema = z.object({
  start: z.number().min(0),
  end: z.number().positive(),
  mode: z
    .enum(["closeup", "blur_fill", "split_duo", "gaming_split", "facecam_closeup"])
    .default("closeup"),
  focusX: z.number().min(0).max(1).default(0.5),
  focusY: z.number().min(0).max(1).default(0.5),
  zoom: z.number().min(1.0).max(2.6).default(1.0),
  // For split_duo / gaming_split: top & bottom crop focus points
  topFocusX: z.number().min(0).max(1).default(0.5),
  topFocusY: z.number().min(0).max(1).default(0.5),
  topZoom: z.number().min(1.0).max(2.6).default(1.15),
  bottomFocusX: z.number().min(0).max(1).default(0.45),
  bottomFocusY: z.number().min(0).max(1).default(0.52),
  bottomZoom: z.number().min(1.0).max(2.6).default(1.05),
  showFacecamPip: z.boolean().default(false),
  filter: z.enum(["none", "bw", "bw_cctv", "warm"]).default("none"),
  blurBg: z.boolean().default(false),
  // Safe vertical subtitle anchor (percent from top, 20-76) to avoid covering faces/focal objects
  captionY: z.number().min(20).max(76).optional(),
});

export const BgmTrackSchema = z.object({
  src: z.string(),
  start: z.number().min(0),
  end: z.number().positive(),
  volume: z.number().min(0).max(1.5).default(0.18),
  loop: z.boolean().default(true),
});

export const MemeEffectSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("zoom_punch"),
    at: z.number().min(0),
    duration: z.number().positive().default(0.45),
    scale: z.number().min(1.02).max(2.2).default(1.22),
    sfx: z.string().optional(),
    sfxVolume: z.number().min(0).max(1.5).default(0.85),
  }),
  z.object({
    type: z.literal("shake"),
    at: z.number().min(0),
    duration: z.number().positive().default(0.5),
    intensity: z.number().min(2).max(60).default(18),
    sfx: z.string().optional(),
    sfxVolume: z.number().min(0).max(1.5).default(0.85),
  }),
  z.object({
    type: z.literal("meme_popup"),
    at: z.number().min(0),
    duration: z.number().positive().default(2.0),
    asset: z.string(),
    mediaType: z.enum(["image", "gif", "video"]).default("image"),
    position: z
      .enum(["top-right", "top-left", "center", "bottom-right", "bottom-left", "fullscreen"])
      .default("top-right"),
    size: z.number().min(140).max(1080).default(360),
    muted: z.boolean().default(false),
    volume: z.number().min(0).max(1.5).default(0.9),
    sfx: z.string().optional(),
    sfxVolume: z.number().min(0).max(1.5).default(0.85),
  }),
  z.object({
    type: z.literal("chat_spotlight"),
    at: z.number().min(0),
    duration: z.number().positive().default(2.6),
    author: z.string().default("Viewer"),
    authorColor: z.string().default("#F59E0B"),
    message: z.string(),
    dimBackground: z.boolean().default(true),
    sfx: z.string().optional(),
    sfxVolume: z.number().min(0).max(1.5).default(0.85),
  }),
  z.object({
    type: z.literal("freeze_dramatic"),
    at: z.number().min(0),
    duration: z.number().positive().default(2.0),
    label: z.string().default("WASTED"),
    accentColor: z.string().default("#FF3B30"),
    sfx: z.string().optional(),
    sfxVolume: z.number().min(0).max(1.5).default(0.9),
  }),
  z.object({
    type: z.literal("flash_filter"),
    at: z.number().min(0),
    duration: z.number().positive().default(0.45),
    variant: z.enum(["red_flash", "deep_fry", "invert", "bw"]).default("red_flash"),
    sfx: z.string().optional(),
    sfxVolume: z.number().min(0).max(1.5).default(0.85),
  }),
  z.object({
    type: z.literal("sfx_only"),
    at: z.number().min(0),
    sfx: z.string(),
    sfxVolume: z.number().min(0).max(1.5).default(0.85),
  }),
]);

export const AutoclipShortSchema = z.object({
  title: z.string().default("Autoclip Preview"),
  videoSrc: z.string().default(""),
  durationInSeconds: z.number().positive().default(8),
  fps: z.number().int().min(24).max(60).default(30),
  aspect: z.enum(["9:16", "16:9"]).default("9:16"),
  trimBeforeSeconds: z.number().min(0).default(0),
  focusX: z.number().min(0).max(1).default(0.5),
  hook: z.string().default(""),
  hookDurationSeconds: z.number().min(0).default(0),
  accentColor: z.string().default("#FFD43B"),
  uppercase: z.boolean().default(true),
  captionStyle: z.enum(["classic", "nyoman", "wielino"]).default("classic"),
  captionPosition: z.enum(["bottom", "middle", "top"]).default("bottom"),
  speakerStyles: z.record(z.string(), SpeakerStyleSchema).default({}),
  showProgressBar: z.boolean().default(true),
  watermark: z.string().default(""),
  facecamRect: FacecamRectSchema.optional(),
  cameraSegments: z.array(CameraSegmentSchema).default([]),
  bgmTracks: z.array(BgmTrackSchema).default([]),
  captions: z.array(CaptionItemSchema).default([]),
  effects: z.array(MemeEffectSchema).default([]),
});

export type FacecamRect = z.infer<typeof FacecamRectSchema>;

export type CaptionItem = z.infer<typeof CaptionItemSchema>;
export type SpeakerStyle = z.infer<typeof SpeakerStyleSchema>;
export type CameraSegment = z.infer<typeof CameraSegmentSchema>;
export type BgmTrack = z.infer<typeof BgmTrackSchema>;
export type MemeEffect = z.infer<typeof MemeEffectSchema>;
export type AutoclipShortProps = z.infer<typeof AutoclipShortSchema>;

export const AutoclipThumbnailSchema = z.object({
  videoSrc: z.string().default(""),
  imageSrc: z.string().optional(),
  frameAtSeconds: z.number().min(0).default(1),
  fps: z.number().int().min(24).max(60).default(30),
  mode: z.enum(["closeup", "blur_fill", "split_duo", "gaming_split"]).default("closeup"),
  facecamRect: FacecamRectSchema.optional(),
  focusX: z.number().min(0).max(1).default(0.5),
  focusY: z.number().min(0).max(1).default(0.5),
  zoom: z.number().min(1.0).max(2.6).default(1.12),
  topFocusX: z.number().min(0).max(1).default(0.5),
  topFocusY: z.number().min(0).max(1).default(0.5),
  topZoom: z.number().min(1.0).max(2.6).default(1.06),
  bottomFocusX: z.number().min(0).max(1).default(0.45),
  bottomFocusY: z.number().min(0).max(1).default(0.54),
  bottomZoom: z.number().min(1.0).max(2.6).default(1.08),
  headline: z.string().default("MOMEN PALING PECAH!"),
  subline: z.string().default(""),
  accentColor: z.string().default("#FFD43B"),
  glowColor: z.string().default("#000000"),
  italic: z.boolean().default(false),
  textY: z.number().min(20).max(76).optional(),
  memeSticker: z.string().optional(),
});

export type AutoclipThumbnailProps = z.infer<typeof AutoclipThumbnailSchema>;
