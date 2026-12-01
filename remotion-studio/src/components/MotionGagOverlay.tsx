import React from "react";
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

type MotionGagEffect = Extract<MemeEffect, { type: "motion_gag" }>;

const resolveSrc = (asset: string): string => {
  if (
    asset.startsWith("http://") ||
    asset.startsWith("https://") ||
    asset.startsWith("data:")
  ) {
    return asset;
  }
  return staticFile(asset.replace(/^\/+/, ""));
};

const BrickWallBackdrop: React.FC<{
  readonly slideProgress: number;
  readonly opacity: number;
}> = ({ slideProgress, opacity }) => {
  const translateY = interpolate(slideProgress, [0, 1], [1920, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        transform: `translateY(${translateY}px)`,
        opacity,
        backgroundColor: "#F7F5EE",
        pointerEvents: "none",
      }}
    >
      <svg
        width="1080"
        height="1920"
        viewBox="0 0 1080 1920"
        style={{ position: "absolute", inset: 0 }}
      >
        <defs>
          <pattern
            id="cow-brick-wall"
            width="240"
            height="120"
            patternUnits="userSpaceOnUse"
          >
            <rect width="240" height="120" fill="#F7F5EE" />
            {/* Row 1 */}
            <rect
              x="4"
              y="4"
              width="232"
              height="52"
              rx="6"
              fill="#FAF8F3"
              stroke="#E6E2D6"
              strokeWidth="4"
            />
            {/* Row 2 staggered */}
            <rect
              x="-116"
              y="64"
              width="232"
              height="52"
              rx="6"
              fill="#FAF8F3"
              stroke="#E6E2D6"
              strokeWidth="4"
            />
            <rect
              x="124"
              y="64"
              width="232"
              height="52"
              rx="6"
              fill="#FAF8F3"
              stroke="#E6E2D6"
              strokeWidth="4"
            />
          </pattern>
        </defs>
        <rect width="1080" height="1920" fill="url(#cow-brick-wall)" />
      </svg>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 75% 65% at 50% 44%, rgba(255,255,255,0) 40%, rgba(196,190,175,0.28) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

const GarageVaultPropBackdrop: React.FC<{
  readonly slideProgress: number;
  readonly floatDeg: number;
  readonly opacity: number;
  readonly headerText: string;
  readonly counterText: string;
}> = ({ slideProgress, floatDeg, opacity, headerText, counterText }) => {
  const translateY = interpolate(slideProgress, [0, 1], [1900, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const enterTilt = interpolate(slideProgress, [0, 1], [-8.5, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        opacity,
        pointerEvents: "none",
      }}
    >
      {/* Clean stylized white cartoon vault/garage prop (exact @aerebusaiii fridge slide-up & tilt!) */}
      <div
        style={{
          width: 870,
          height: 1580,
          borderRadius: 52,
          backgroundColor: "#FAFBFD",
          border: "14px solid #CBD5E1",
          boxShadow:
            "0 34px 80px rgba(0,0,0,0.42), inset 0 6px 0 rgba(255,255,255,0.95)",
          transform: `translateY(${translateY}px) rotate(${enterTilt + floatDeg}deg)`,
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Top door section header (fridge upper compartment aesthetic) */}
        <div
          style={{
            height: 210,
            borderBottom: "10px solid #D5DEE8",
            backgroundColor: "#F2F5F9",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 56px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div
              style={{
                width: 24,
                height: 82,
                borderRadius: 12,
                backgroundColor: "#94A3B8",
              }}
            />
            <div
              style={{
                fontFamily: comicFont,
                fontWeight: 900,
                fontSize: 40,
                color: "#334155",
                letterSpacing: "0.02em",
              }}
            >
              {headerText}
            </div>
          </div>
          <div
            style={{
              fontFamily: comicFont,
              fontWeight: 900,
              fontSize: 34,
              color: "#E64980",
            }}
          >
            {counterText}
          </div>
        </div>

        {/* Main body with clean 3x3 vehicle vault grid + left vertical handle */}
        <div
          style={{
            flex: 1,
            position: "relative",
            padding: "64px 74px 420px 104px",
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gridTemplateRows: "repeat(3, 1fr)",
            gap: 24,
          }}
        >
          {/* Cartoon vertical handle on the left edge (fridge vibe) */}
          <div
            style={{
              position: "absolute",
              left: 34,
              top: 86,
              width: 22,
              height: 210,
              borderRadius: 12,
              backgroundColor: "#94A3B8",
            }}
          />

          {Array.from({ length: 9 }).map((_, idx) => {
            const isCenter = idx === 4;
            return (
              <div
                key={idx}
                style={{
                  borderRadius: 24,
                  backgroundColor: isCenter ? "#FFF7ED" : "#EEF2F7",
                  border: isCenter
                    ? "7px solid #F59E0B"
                    : "5px solid #D5DEE8",
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  boxShadow: isCenter
                    ? "0 10px 26px rgba(245,158,11,0.22)"
                    : "none",
                }}
              >
                {!isCenter ? (
                  <svg width="58" height="68" viewBox="0 0 58 68" fill="none">
                    <path
                      d="M16 30V20C16 12.8 21.8 7 29 7C36.2 7 42 12.8 42 20V30"
                      stroke="#94A3B8"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    <rect
                      x="8"
                      y="28"
                      width="42"
                      height="32"
                      rx="10"
                      fill="#CBD5E1"
                    />
                    <circle cx="29" cy="43" r="4.5" fill="#64748B" />
                  </svg>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const FallSplatSvg: React.FC<{
  readonly isSplat: boolean;
  readonly spinDeg: number;
}> = ({ isSplat, spinDeg }) => {
  if (!isSplat) {
    // Beat 1: Falling cartoon stick-character waving arms with 12M tag
    return (
      <svg width="480" height="480" viewBox="0 0 480 480" fill="none">
        {/* White die-cut sticker halo behind character */}
        <g filter="url(#sticker-shadow)">
          {/* Wind lines */}
          <path
            d="M110 70V135M370 85V155M155 42V92M325 48V100"
            stroke="#FFFFFF"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M110 70V135M370 85V155M155 42V92M325 48V100"
            stroke="#64748B"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Cartoon body in falling pose */}
          <g stroke="#FFFFFF" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="240" cy="175" r="56" />
            <path d="M240 232V338" />
            <path d="M240 264L142 198" />
            <path d="M240 264L338 198" />
            <path d="M240 338L178 418" />
            <path d="M240 338L308 408" />
          </g>
          {/* Head */}
          <circle
            cx="240"
            cy="175"
            r="56"
            fill="#FFE0B2"
            stroke="#1E293B"
            strokeWidth="11"
          />
          {/* Panic eyes & O-mouth */}
          <circle cx="220" cy="166" r="8" fill="#1E293B" />
          <circle cx="260" cy="166" r="8" fill="#1E293B" />
          <ellipse cx="240" cy="196" rx="13" ry="16" fill="#EF4444" stroke="#1E293B" strokeWidth="6" />
          {/* T-shirt torso */}
          <path
            d="M204 236H276L284 340H196L204 236Z"
            fill="#22C55E"
            stroke="#1E293B"
            strokeWidth="11"
            strokeLinejoin="round"
          />
          {/* Arms up */}
          <path d="M202 256L138 196" stroke="#1E293B" strokeWidth="14" strokeLinecap="round" />
          <path d="M278 256L342 196" stroke="#1E293B" strokeWidth="14" strokeLinecap="round" />
          {/* Legs kicking */}
          <path d="M216 340L178 418" stroke="#1E293B" strokeWidth="15" strokeLinecap="round" />
          <path d="M264 340L308 408" stroke="#1E293B" strokeWidth="15" strokeLinecap="round" />
        </g>
        <defs>
          <filter id="sticker-shadow" x="40" y="10" width="400" height="450" filterUnits="userSpaceOnUse">
            <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000000" floodOpacity="0.32" />
          </filter>
        </defs>
      </svg>
    );
  }

  // Beat 2: SPLAT flat against the brick wall (exact @aerebusaiii cow-on-wall energy!)
  return (
    <svg width="560" height="560" viewBox="0 0 560 560" fill="none">
      <g filter="url(#splat-shadow)">
        {/* Cartoon radial impact burst lines */}
        <path
          d="M64 180L106 205M496 180L454 205M72 375L114 352M488 375L446 352M280 44V86"
          stroke="#CBD5E1"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Splayed arms & legs flat against wall */}
        <path
          d="M198 254L104 156"
          stroke="#1E293B"
          strokeWidth="22"
          strokeLinecap="round"
        />
        <path
          d="M362 254L456 156"
          stroke="#1E293B"
          strokeWidth="22"
          strokeLinecap="round"
        />
        {/* Hands stuck flat */}
        <circle cx="98" cy="150" r="18" fill="#FFE0B2" stroke="#1E293B" strokeWidth="9" />
        <circle cx="462" cy="150" r="18" fill="#FFE0B2" stroke="#1E293B" strokeWidth="9" />

        {/* Legs splayed flat */}
        <path d="M236 376L190 482" stroke="#1E293B" strokeWidth="24" strokeLinecap="round" />
        <path d="M324 376L370 482" stroke="#1E293B" strokeWidth="24" strokeLinecap="round" />
        {/* Shoes */}
        <ellipse cx="174" cy="492" rx="30" ry="16" fill="#334155" stroke="#1E293B" strokeWidth="8" />
        <ellipse cx="386" cy="492" rx="30" ry="16" fill="#334155" stroke="#1E293B" strokeWidth="8" />

        {/* Torso flattened */}
        <rect
          x="198"
          y="236"
          width="164"
          height="152"
          rx="36"
          fill="#22C55E"
          stroke="#1E293B"
          strokeWidth="12"
        />
        {/* Crisp "12M" on shirt */}
        <text
          x="280"
          y="330"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="50"
          fontWeight="900"
          fontFamily="sans-serif"
        >
          12M
        </text>

        {/* Head flattened against wall with X-X dizzy eyes */}
        <ellipse
          cx="280"
          cy="176"
          rx="68"
          ry="58"
          fill="#FFE0B2"
          stroke="#1E293B"
          strokeWidth="12"
        />
        {/* X X eyes */}
        <path d="M242 158L264 180M264 158L242 180" stroke="#1E293B" strokeWidth="8" strokeLinecap="round" />
        <path d="M296 158L318 180M318 158L296 180" stroke="#1E293B" strokeWidth="8" strokeLinecap="round" />
        {/* Wavy dizzy mouth */}
        <path
          d="M255 204Q268 194 280 204T305 204"
          stroke="#1E293B"
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
        />
      </g>

      {/* Spinning dizzy cartoon stars above head */}
      <g transform={`translate(280, 96) rotate(${spinDeg})`}>
        <polygon
          points="-78,-10 -70,4 -56,6 -66,16 -64,30 -78,22 -92,30 -90,16 -100,6 -86,4"
          fill="#FACC15"
          stroke="#1E293B"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <polygon
          points="78,-18 85,-6 98,-4 89,5 91,18 78,11 65,18 67,5 58,-4 71,-6"
          fill="#FACC15"
          stroke="#1E293B"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      </g>

      <defs>
        <filter id="splat-shadow" x="40" y="30" width="480" height="510" filterUnits="userSpaceOnUse">
          <feDropShadow dx="6" dy="14" stdDeviation="10" floodColor="#1E293B" floodOpacity="0.22" />
        </filter>
      </defs>
    </svg>
  );
};

const MiniCarSvg: React.FC<{ readonly bouncePx: number }> = ({ bouncePx }) => (
  <svg width="620" height="440" viewBox="0 0 620 440" fill="none">
    <g transform={`translate(0, ${bouncePx})`} filter="url(#car-shadow)">
      {/* Thick white die-cut sticker contour */}
      <g stroke="#FFFFFF" strokeWidth="30" strokeLinejoin="round" strokeLinecap="round">
        <path d="M135 280H495C518 280 532 262 532 240V212C532 184 510 166 476 164L412 158L364 96C348 76 324 68 294 68H220C186 68 164 86 150 118L124 176C100 184 88 202 88 228V244C88 266 108 280 135 280Z" />
        <circle cx="192" cy="292" r="56" />
        <circle cx="432" cy="292" r="56" />
      </g>

      {/* Cute chubby red Boomazoom mini-car body */}
      <path
        d="M135 280H495C518 280 532 262 532 240V212C532 184 510 166 476 164L412 158L364 96C348 76 324 68 294 68H220C186 68 164 86 150 118L124 176C100 184 88 202 88 228V244C88 266 108 280 135 280Z"
        fill="#EF4444"
        stroke="#1E293B"
        strokeWidth="12"
        strokeLinejoin="round"
      />
      {/* Roof highlight */}
      <path
        d="M198 88H318"
        stroke="#FCA5A5"
        strokeWidth="12"
        strokeLinecap="round"
      />
      {/* Side windows */}
      <path
        d="M180 168L198 112C204 98 214 94 232 94H276V168H180Z"
        fill="#BAE6FD"
        stroke="#1E293B"
        strokeWidth="10"
        strokeLinejoin="round"
      />
      <path
        d="M300 94H322C336 94 346 100 356 112L394 168H300V94Z"
        fill="#BAE6FD"
        stroke="#1E293B"
        strokeWidth="10"
        strokeLinejoin="round"
      />
      {/* Yellow headlight & bumper */}
      <rect
        x="484"
        y="194"
        width="38"
        height="26"
        rx="10"
        fill="#FDE047"
        stroke="#1E293B"
        strokeWidth="8"
      />
      <rect
        x="96"
        y="202"
        width="26"
        height="28"
        rx="8"
        fill="#FB923C"
        stroke="#1E293B"
        strokeWidth="8"
      />
      {/* Comically tiny racing stripe */}
      <rect x="130" y="218" width="350" height="16" rx="8" fill="#FFFFFF" opacity="0.9" />

      {/* Chunky cartoon wheels */}
      <circle cx="192" cy="292" r="56" fill="#334155" stroke="#1E293B" strokeWidth="12" />
      <circle cx="192" cy="292" r="24" fill="#E2E8F0" stroke="#1E293B" strokeWidth="8" />
      <circle cx="432" cy="292" r="56" fill="#334155" stroke="#1E293B" strokeWidth="12" />
      <circle cx="432" cy="292" r="24" fill="#E2E8F0" stroke="#1E293B" strokeWidth="8" />

      {/* Cute little exhaust puff */}
      <circle cx="54" cy="252" r="18" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="6" />
      <circle cx="28" cy="230" r="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="5" />
    </g>
    <defs>
      <filter id="car-shadow" x="0" y="30" width="600" height="390" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="16" stdDeviation="14" floodColor="#000000" floodOpacity="0.34" />
      </filter>
    </defs>
  </svg>
);

const GoldenShieldSvg: React.FC = () => (
  <svg width="340" height="360" viewBox="0 0 340 360" fill="none">
    <g filter="url(#shield-shadow)">
      {/* White die-cut sticker border */}
      <path
        d="M170 28L296 74V166C296 248 242 308 170 334C98 308 44 248 44 166V74L170 28Z"
        stroke="#FFFFFF"
        strokeWidth="28"
        strokeLinejoin="round"
      />
      {/* Shield base */}
      <path
        d="M170 28L296 74V166C296 248 242 308 170 334C98 308 44 248 44 166V74L170 28Z"
        fill="#FACC15"
        stroke="#1E293B"
        strokeWidth="12"
        strokeLinejoin="round"
      />
      {/* Inner glossy shield */}
      <path
        d="M170 54L270 92V164C270 230 226 280 170 302C114 280 70 230 70 164V92L170 54Z"
        fill="#FEF08A"
      />
      {/* Star emblem */}
      <polygon
        points="170,104 190,148 238,154 202,186 212,234 170,210 128,234 138,186 102,154 150,148"
        fill="#F59E0B"
        stroke="#1E293B"
        strokeWidth="9"
        strokeLinejoin="round"
      />
    </g>
    <defs>
      <filter id="shield-shadow" x="10" y="0" width="320" height="360" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000000" floodOpacity="0.38" />
      </filter>
    </defs>
  </svg>
);

const SkyscraperJumpSvg: React.FC<{
  readonly tiltDeg: number;
  readonly jumperShift: number;
}> = ({ tiltDeg, jumperShift }) => (
  <svg width="520" height="440" viewBox="0 0 520 440" fill="none">
    <g filter="url(#tower-shadow)">
      {/* Tilting cartoon skyscraper with thick white die-cut sticker halo */}
      <g transform={`translate(185, 370) rotate(${tiltDeg}) translate(-185, -370)`}>
        <rect
          x="96"
          y="74"
          width="178"
          height="304"
          rx="22"
          stroke="#FFFFFF"
          strokeWidth="30"
          strokeLinejoin="round"
        />
        <rect
          x="96"
          y="74"
          width="178"
          height="304"
          rx="22"
          fill="#64748B"
          stroke="#1E293B"
          strokeWidth="12"
          strokeLinejoin="round"
        />
        {/* Warning construction top stripe */}
        <rect x="108" y="86" width="154" height="30" rx="8" fill="#FACC15" stroke="#1E293B" strokeWidth="7" />
        {/* Cartoon cyan windows grid */}
        {[136, 198, 260, 320].map((wy) => (
          <g key={wy}>
            <rect x="122" y={wy} width="46" height="38" rx="8" fill="#BAE6FD" stroke="#1E293B" strokeWidth="7" />
            <rect x="198" y={wy} width="46" height="38" rx="8" fill="#BAE6FD" stroke="#1E293B" strokeWidth="7" />
          </g>
        ))}
        {/* Comic crack zig-zag */}
        <path
          d="M98 228L136 244L118 264L164 282"
          stroke="#1E293B"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Cute leaping stick-hero jumping off the roof! */}
      <g transform={`translate(${jumperShift}, ${-Math.sin(jumperShift * 0.04) * 34})`}>
        {/* Speed trail arcs */}
        <path d="M254 134Q292 102 328 118" stroke="#FFFFFF" strokeWidth="14" strokeLinecap="round" />
        <path d="M254 134Q292 102 328 118" stroke="#38BDF8" strokeWidth="6" strokeLinecap="round" strokeDasharray="14 14" />
        {/* White die-cut halo around jumper */}
        <g stroke="#FFFFFF" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="386" cy="116" r="34" />
          <path d="M368 148L334 206" />
          <path d="M364 156L424 148" />
          <path d="M334 206L388 232" />
          <path d="M334 206L294 246" />
        </g>
        <circle cx="386" cy="116" r="34" fill="#FFE0B2" stroke="#1E293B" strokeWidth="10" />
        {/* Cool sunglasses */}
        <rect x="378" y="106" width="32" height="14" rx="5" fill="#1E293B" />
        {/* Green action shirt */}
        <path d="M342 146L388 158L364 218L318 202Z" fill="#22C55E" stroke="#1E293B" strokeWidth="10" strokeLinejoin="round" />
        <path d="M372 158L428 146" stroke="#1E293B" strokeWidth="12" strokeLinecap="round" />
        <path d="M342 206L392 232" stroke="#1E293B" strokeWidth="13" strokeLinecap="round" />
        <path d="M326 204L290 248" stroke="#1E293B" strokeWidth="13" strokeLinecap="round" />
      </g>
    </g>
    <defs>
      <filter id="tower-shadow" x="30" y="20" width="460" height="400" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="16" stdDeviation="14" floodColor="#000000" floodOpacity="0.34" />
      </filter>
    </defs>
  </svg>
);

const BoomHeliSvg: React.FC<{
  readonly rotorScaleX: number;
  readonly hoverY: number;
}> = ({ rotorScaleX, hoverY }) => (
  <svg width="560" height="400" viewBox="0 0 560 400" fill="none">
    <g transform={`translate(0, ${hoverY})`} filter="url(#heli-shadow)">
      {/* White die-cut sticker border */}
      <g stroke="#FFFFFF" strokeWidth="30" strokeLinejoin="round" strokeLinecap="round">
        <path d="M180 186C180 132 232 108 310 108C390 108 446 142 454 200C460 242 424 274 358 274H236C198 274 180 246 180 186Z" />
        <path d="M184 196L86 178L72 140L102 144L118 172" />
        <path d="M226 306H404M264 274V306M364 274V306" />
      </g>
      {/* Spinning top rotor */}
      <g transform={`translate(308, 72) scale(${rotorScaleX}, 1) translate(-308, -72)`}>
        <rect x="132" y="60" width="352" height="22" rx="11" fill="#334155" stroke="#FFFFFF" strokeWidth="14" />
        <rect x="132" y="60" width="352" height="22" rx="11" fill="#334155" stroke="#1E293B" strokeWidth="8" />
      </g>
      <rect x="296" y="78" width="24" height="34" rx="6" fill="#475569" stroke="#1E293B" strokeWidth="8" />
      {/* Tail boom & rear fin */}
      <path d="M192 186L84 176L72 132L108 136L122 164L196 170Z" fill="#475569" stroke="#1E293B" strokeWidth="10" strokeLinejoin="round" />
      <circle cx="84" cy="176" r="24" fill="#FACC15" stroke="#1E293B" strokeWidth="8" />
      {/* Chubby cartoon heli body */}
      <path
        d="M180 186C180 132 232 108 310 108C390 108 446 142 454 200C460 242 424 274 358 274H236C198 274 180 246 180 186Z"
        fill="#334155"
        stroke="#1E293B"
        strokeWidth="12"
        strokeLinejoin="round"
      />
      {/* Red danger stripe */}
      <rect x="192" y="218" width="248" height="22" rx="10" fill="#EF4444" stroke="#1E293B" strokeWidth="6" />
      {/* Cockpit glass */}
      <path d="M322 126C378 126 420 150 430 198H322V126Z" fill="#7DD3FC" stroke="#1E293B" strokeWidth="10" strokeLinejoin="round" />
      {/* Landing skids */}
      <path d="M220 308H408M264 274V308M364 274V308" stroke="#1E293B" strokeWidth="12" strokeLinecap="round" />
    </g>
    <defs>
      <filter id="heli-shadow" x="20" y="20" width="520" height="350" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="16" stdDeviation="14" floodColor="#000000" floodOpacity="0.34" />
      </filter>
    </defs>
  </svg>
);

const TamatTrophySvg: React.FC<{ readonly twinkle: number }> = ({ twinkle }) => (
  <svg width="420" height="420" viewBox="0 0 420 420" fill="none">
    <g filter="url(#trophy-shadow)">
      {/* White die-cut sticker border */}
      <g stroke="#FFFFFF" strokeWidth="30" strokeLinejoin="round" strokeLinecap="round">
        <path d="M124 88H296V182C296 236 258 276 210 276C162 276 124 236 124 182V88Z" />
        <path d="M124 114H74C74 170 96 202 132 204" />
        <path d="M296 114H346C346 170 324 202 288 204" />
        <rect x="176" y="274" width="68" height="44" rx="10" />
        <rect x="132" y="314" width="156" height="44" rx="14" />
      </g>
      {/* Handles */}
      <path d="M124 114H74C74 170 96 202 132 204" stroke="#F59E0B" strokeWidth="18" strokeLinecap="round" fill="none" />
      <path d="M124 114H74C74 170 96 202 132 204" stroke="#1E293B" strokeWidth="10" strokeLinecap="round" fill="none" />
      <path d="M296 114H346C346 170 324 202 288 204" stroke="#F59E0B" strokeWidth="18" strokeLinecap="round" fill="none" />
      <path d="M296 114H346C346 170 324 202 288 204" stroke="#1E293B" strokeWidth="10" strokeLinecap="round" fill="none" />
      {/* Cup body */}
      <path d="M124 88H296V182C296 236 258 276 210 276C162 276 124 236 124 182V88Z" fill="#FACC15" stroke="#1E293B" strokeWidth="12" strokeLinejoin="round" />
      <path d="M150 108V178C150 212 172 238 204 246" stroke="#FEF9C3" strokeWidth="14" strokeLinecap="round" />
      {/* Star inside trophy */}
      <polygon
        points="210,122 224,154 258,158 232,180 240,214 210,196 180,214 188,180 162,158 196,154"
        fill="#FFFFFF"
        stroke="#1E293B"
        strokeWidth="8"
        strokeLinejoin="round"
      />
      {/* Stem & base */}
      <rect x="178" y="272" width="64" height="44" rx="8" fill="#F59E0B" stroke="#1E293B" strokeWidth="11" />
      <rect x="132" y="312" width="156" height="46" rx="14" fill="#334155" stroke="#1E293B" strokeWidth="12" />
      <rect x="164" y="326" width="92" height="18" rx="6" fill="#FACC15" />
    </g>
    {/* Twinkling sparkle stars */}
    <g transform={`translate(76, 66) scale(${0.85 + twinkle * 0.25})`}>
      <polygon points="0,-24 6,-6 24,0 6,6 0,24 -6,6 -24,0 -6,-6" fill="#FDE047" stroke="#1E293B" strokeWidth="5" />
    </g>
    <g transform={`translate(346, 78) scale(${1.05 - twinkle * 0.2})`}>
      <polygon points="0,-20 5,-5 20,0 5,5 0,20 -5,5 -20,0 -5,-5" fill="#4ADE80" stroke="#1E293B" strokeWidth="5" />
    </g>
    <defs>
      <filter id="trophy-shadow" x="30" y="30" width="360" height="360" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000000" floodOpacity="0.36" />
      </filter>
    </defs>
  </svg>
);

const IndoFlagBadgeSvg: React.FC<{ readonly waveOffset: number }> = ({ waveOffset }) => (
  <svg width="460" height="360" viewBox="0 0 460 360" fill="none">
    <g transform={`rotate(${waveOffset}, 230, 180)`} filter="url(#indo-shadow)">
      {/* Thick white die-cut sticker halo */}
      <rect x="78" y="68" width="304" height="206" rx="34" stroke="#FFFFFF" strokeWidth="32" />
      {/* Merah (Red top half) */}
      <path d="M78 102C78 83.2 93.2 68 112 68H348C366.8 68 382 83.2 382 102V171H78V102Z" fill="#EF4444" />
      {/* Putih (White bottom half) */}
      <path d="M78 171H382V240C382 258.8 366.8 274 348 274H112C93.2 274 78 258.8 78 240V171Z" fill="#FFFFFF" />
      {/* Crisp glossy highlight */}
      <path d="M112 92H214" stroke="#FCA5A5" strokeWidth="10" strokeLinecap="round" />
      {/* Outer dark comic border */}
      <rect x="78" y="68" width="304" height="206" rx="34" stroke="#1E293B" strokeWidth="12" />
      {/* Center divider line */}
      <line x1="84" y1="171" x2="376" y2="171" stroke="#E2E8F0" strokeWidth="4" />
      {/* Golden star pin on top-right corner */}
      <g transform="translate(366, 76)">
        <circle cx="0" cy="0" r="34" fill="#FACC15" stroke="#FFFFFF" strokeWidth="10" />
        <circle cx="0" cy="0" r="34" stroke="#1E293B" strokeWidth="7" />
        <polygon points="0,-18 5,-5 18,-4 8,4 11,17 0,10 -11,17 -8,4 -18,-4 -5,-5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="4" strokeLinejoin="round" />
      </g>
    </g>
    <defs>
      <filter id="indo-shadow" x="30" y="20" width="400" height="310" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000000" floodOpacity="0.36" />
      </filter>
    </defs>
  </svg>
);

const MoneyBagSvg: React.FC<{ readonly bouncePx: number }> = ({ bouncePx }) => (
  <svg width="420" height="420" viewBox="0 0 420 420" fill="none">
    <g transform={`translate(0, ${bouncePx})`} filter="url(#bag-shadow)">
      {/* Thick white die-cut sticker contour */}
      <g stroke="#FFFFFF" strokeWidth="30" strokeLinejoin="round" strokeLinecap="round">
        <path d="M164 110L138 66H282L256 110" />
        <path d="M164 118C104 156 86 226 98 292C108 342 152 364 210 364C268 364 312 342 322 292C334 226 316 156 256 118H164Z" />
      </g>
      {/* Top ruffle */}
      <path d="M164 114L138 66H282L256 114H164Z" fill="#22C55E" stroke="#1E293B" strokeWidth="12" strokeLinejoin="round" />
      {/* Chubby green bag body */}
      <path
        d="M164 118C104 156 86 226 98 292C108 342 152 364 210 364C268 364 312 342 322 292C334 226 316 156 256 118H164Z"
        fill="#34A853"
        stroke="#1E293B"
        strokeWidth="12"
        strokeLinejoin="round"
      />
      {/* Yellow rope tie */}
      <rect x="150" y="106" width="120" height="24" rx="12" fill="#FACC15" stroke="#1E293B" strokeWidth="10" />
      {/* Crisp $ sign */}
      <text x="210" y="286" textAnchor="middle" fill="#FEF08A" stroke="#1E293B" strokeWidth="10" paintOrder="stroke fill" fontSize="136" fontWeight="900" fontFamily="sans-serif">
        $
      </text>
      {/* Floating gold coins */}
      <circle cx="88" cy="140" r="24" fill="#FACC15" stroke="#1E293B" strokeWidth="8" />
      <circle cx="338" cy="158" r="20" fill="#FDE047" stroke="#1E293B" strokeWidth="8" />
    </g>
    <defs>
      <filter id="bag-shadow" x="30" y="20" width="360" height="370" filterUnits="userSpaceOnUse">
        <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000000" floodOpacity="0.36" />
      </filter>
    </defs>
  </svg>
);

export const MotionGagOverlay: React.FC<{
  readonly effect: MotionGagEffect;
}> = ({ effect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const durationFrames = Math.max(12, Math.round(effect.duration * fps));
  const phase2Frame = Math.max(4, Math.round((effect.phase2At ?? 0.6) * fps));
  const inPhase2 = frame >= phase2Frame;
  const f2 = Math.max(0, frame - phase2Frame);

  // Clean snappy exit over last 4 frames
  const exitProgress = interpolate(
    frame,
    [Math.max(phase2Frame + 4, durationFrames - 4), durationFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  // Phase 1 elastic pop-in (exact @aerebusaiii cow pop!)
  const enterScale = interpolate(frame, [0, 8], [0.22, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.spring({ damping: 11, stiffness: 280 }),
  });

  // Backdrop slide-up progress in Phase 2 (7-8 frames crisp ease-out)
  const backdropSlide = inPhase2
    ? interpolate(f2, [0, 8], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.bezier(0.2, 1, 0.3, 1),
      })
    : 0;

  // --- PRESET 1: fall_splat (exact cow1 brick-wall splat!) ---
  if (effect.preset === "fall_splat") {
    // Elastic squash-and-stretch on wall splat
    const splatScaleX = inPhase2
      ? f2 < 4
        ? interpolate(f2, [0, 4], [0.78, 1.24])
        : f2 < 9
          ? interpolate(f2, [4, 9], [1.24, 0.94])
          : f2 < 14
            ? interpolate(f2, [9, 14], [0.94, 1.0])
            : 1 + Math.sin(f2 * 0.25) * 0.02
      : 1;
    const splatScaleY = inPhase2
      ? f2 < 4
        ? interpolate(f2, [0, 4], [1.22, 0.78])
        : f2 < 9
          ? interpolate(f2, [4, 9], [0.78, 1.06])
          : f2 < 14
            ? interpolate(f2, [9, 14], [1.06, 1.0])
            : 1 - Math.sin(f2 * 0.25) * 0.02
      : 1;
    const splatDropY = inPhase2
      ? interpolate(f2, [0, 4], [-180, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.out(Easing.quad),
        })
      : Math.sin(frame * 0.4) * 10;

    const badgeScale = inPhase2
      ? interpolate(f2, [5, 13], [0.2, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.spring({ damping: 10, stiffness: 260 }),
        })
      : 0;

    return (
      <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
        {effect.backdrop === "brick_wall" ? (
          <BrickWallBackdrop slideProgress={backdropSlide} opacity={1} />
        ) : null}

        <div
          style={{
            position: "absolute",
            top: `${effect.yPercent ?? 41}%`,
            left: "50%",
            transform: `translate(-50%, -50%) translateY(${splatDropY}px) scale(${enterScale * splatScaleX}, ${enterScale * splatScaleY})`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <FallSplatSvg isSplat={inPhase2} spinDeg={f2 * 9} />
        </div>

        {inPhase2 && effect.badgeText ? (
          <div
            style={{
              position: "absolute",
              top: "58%",
              left: "50%",
              transform: `translate(-50%, -50%) scale(${badgeScale}) rotate(-3deg)`,
              backgroundColor: "#FFFFFF",
              border: "7px solid #1E293B",
              borderRadius: 28,
              padding: "10px 34px",
              boxShadow: "0 12px 26px rgba(0,0,0,0.18)",
              fontFamily: comicFont,
              fontWeight: 900,
              fontSize: 48,
              color: "#E64980",
              letterSpacing: "-0.01em",
              whiteSpace: "nowrap",
            }}
          >
            {effect.badgeText}
          </div>
        ) : null}
      </AbsoluteFill>
    );
  }

  // --- PRESET 2: mini_car_vault (exact cow2 fridge slide-up & magnetic shrink-snap!) ---
  if (effect.preset === "mini_car_vault") {
    // Shrink & magnetic pop right into the center vault slot as the prop slides up
    const shrinkScale = inPhase2
      ? f2 < 8
        ? interpolate(f2, [0, 8], [1.0, 0.36], {
            easing: Easing.bezier(0.22, 1, 0.36, 1),
          })
        : f2 < 14
          ? interpolate(f2, [8, 11, 14], [0.36, 0.43, 0.38])
          : 0.38
      : 1.0;

    // Position moves cleanly from dead-center (45%) into the exact center slot of the 3x3 grid (46.5%)
    const targetY = inPhase2
      ? interpolate(f2, [0, 8], [45, 45.8], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 45;
    const targetX = inPhase2
      ? interpolate(f2, [0, 8], [50, 51.4], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 50;

    const floatDeg = inPhase2 ? Math.sin(f2 * 0.14) * 0.7 : 0;
    const carBounce = inPhase2 ? 0 : Math.sin(frame * 0.55) * 6;

    return (
      <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
        {effect.backdrop === "prop_snap" ? (
          <GarageVaultPropBackdrop
            slideProgress={backdropSlide}
            floatDeg={floatDeg}
            opacity={1}
            headerText="SPAWN VEHICLE"
            counterText={effect.badgeText || "1 / 21"}
          />
        ) : null}

        <div
          style={{
            position: "absolute",
            top: `${targetY}%`,
            left: `${targetX}%`,
            transform: `translate(-50%, -50%) scale(${enterScale * shrinkScale}) rotate(${floatDeg}deg)`,
          }}
        >
          <MiniCarSvg bouncePx={carBounce} />
        </div>
      </AbsoluteFill>
    );
  }

  // --- PRESET 3: invincibility_missing (floating golden shield + red stamp slam) ---
  if (effect.preset === "invincibility_missing") {
    const stampScale = inPhase2
      ? interpolate(f2, [0, 6], [2.4, 1.0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.spring({ damping: 12, stiffness: 320 }),
        })
      : 0;
    const stampOpacity = inPhase2 ? Math.min(1, f2 / 2) : 0;
    const microShakeX =
      inPhase2 && f2 < 5 ? (f2 % 2 === 0 ? 10 : -10) * (1 - f2 / 5) : 0;

    return (
      <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
        <div
          style={{
            position: "absolute",
            top: `${effect.yPercent ?? 19}%`,
            left: "50%",
            transform: `translate(-50%, -50%) translateX(${microShakeX}px) scale(${enterScale})`,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <GoldenShieldSvg />
          {inPhase2 ? (
            <div
              style={{
                position: "absolute",
                transform: `scale(${stampScale}) rotate(-10deg)`,
                opacity: stampOpacity,
                backgroundColor: "#EF4444",
                border: "8px solid #FFFFFF",
                borderRadius: 24,
                padding: "10px 30px",
                boxShadow: "0 14px 32px rgba(0,0,0,0.45)",
                fontFamily: comicFont,
                fontWeight: 900,
                fontSize: 48,
                color: "#FFFFFF",
                letterSpacing: "0.02em",
                whiteSpace: "nowrap",
              }}
            >
              {effect.stampText || "✕ GAK ADA"}
            </div>
          ) : null}
        </div>
      </AbsoluteFill>
    );
  }

  // --- PRESET 4: skyscraper_jump (tilting tower + jumper + comic badge) ---
  if (effect.preset === "skyscraper_jump") {
    const tiltDeg = inPhase2
      ? interpolate(f2, [0, 8], [-6, -15], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        })
      : interpolate(frame, [0, phase2Frame], [0, -6], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
    const jumperShift = inPhase2
      ? interpolate(f2, [0, 12], [0, 42], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.out(Easing.quad),
        })
      : Math.sin(frame * 0.45) * 6;
    const badgeScale = inPhase2
      ? interpolate(f2, [0, 8], [0.2, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.spring({ damping: 10, stiffness: 280 }),
        })
      : 0;
    const scaleFactor = (effect.size ?? 520) / 520;

    return (
      <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
        {effect.backdrop === "brick_wall" ? (
          <BrickWallBackdrop slideProgress={backdropSlide} opacity={1} />
        ) : null}
        <div
          style={{
            position: "absolute",
            top: `${effect.yPercent ?? 54}%`,
            left: "50%",
            transform: `translate(-50%, -50%) scale(${enterScale * scaleFactor})`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <SkyscraperJumpSvg tiltDeg={tiltDeg} jumperShift={jumperShift} />
        </div>
        {inPhase2 && effect.badgeText ? (
          <div
            style={{
              position: "absolute",
              top: `${(effect.yPercent ?? 54) + 14}%`,
              left: "50%",
              transform: `translate(-50%, -50%) scale(${badgeScale}) rotate(-4deg)`,
              backgroundColor: "#FFFFFF",
              border: "7px solid #1E293B",
              borderRadius: 26,
              padding: "10px 32px",
              boxShadow: "0 12px 26px rgba(0,0,0,0.28)",
              fontFamily: comicFont,
              fontWeight: 900,
              fontSize: 44,
              color: "#34A853",
              letterSpacing: "-0.01em",
              whiteSpace: "nowrap",
            }}
          >
            {effect.badgeText}
          </div>
        ) : null}
      </AbsoluteFill>
    );
  }

  // --- PRESET 5: boom_heli (spinning cartoon heli + red/yellow stamp slam) ---
  if (effect.preset === "boom_heli") {
    const rotorScaleX = 0.25 + Math.abs(Math.cos(frame * 1.15)) * 0.75;
    const hoverY = Math.sin(frame * 0.35) * 10;
    const stampScale = inPhase2
      ? interpolate(f2, [0, 6], [2.4, 1.0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.spring({ damping: 11, stiffness: 320 }),
        })
      : 0;
    const stampOpacity = inPhase2 ? Math.min(1, f2 / 2) : 0;
    const microShakeX =
      inPhase2 && f2 < 6 ? (f2 % 2 === 0 ? 12 : -12) * (1 - f2 / 6) : 0;
    const scaleFactor = (effect.size ?? 500) / 560;

    return (
      <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
        <div
          style={{
            position: "absolute",
            top: `${effect.yPercent ?? 54}%`,
            left: "50%",
            transform: `translate(-50%, -50%) translateX(${microShakeX}px) scale(${enterScale * scaleFactor})`,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <BoomHeliSvg rotorScaleX={rotorScaleX} hoverY={hoverY} />
          {inPhase2 ? (
            <div
              style={{
                position: "absolute",
                transform: `scale(${stampScale}) rotate(-10deg)`,
                opacity: stampOpacity,
                backgroundColor: "#EF4444",
                border: "8px solid #FFFFFF",
                borderRadius: 26,
                padding: "10px 34px",
                boxShadow: "0 14px 32px rgba(0,0,0,0.45)",
                fontFamily: comicFont,
                fontWeight: 900,
                fontSize: 52,
                color: "#FEF08A",
                letterSpacing: "0.02em",
                whiteSpace: "nowrap",
              }}
            >
              {effect.stampText || "BOOM! GG!"}
            </div>
          ) : null}
        </div>
      </AbsoluteFill>
    );
  }

  // --- PRESET 6: tamat_trophy (golden GTA VI trophy + celebratory stamp) ---
  if (effect.preset === "tamat_trophy") {
    const twinkle = Math.sin(frame * 0.45);
    const bounceY = Math.sin(frame * 0.25) * 8;
    const stampScale = inPhase2
      ? interpolate(f2, [0, 7], [2.2, 1.0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.spring({ damping: 11, stiffness: 300 }),
        })
      : 0;
    const stampOpacity = inPhase2 ? Math.min(1, f2 / 2) : 0;
    const scaleFactor = (effect.size ?? 420) / 420;

    return (
      <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
        <div
          style={{
            position: "absolute",
            top: `${effect.yPercent ?? 54}%`,
            left: "50%",
            transform: `translate(-50%, -50%) translateY(${bounceY}px) scale(${enterScale * scaleFactor})`,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <TamatTrophySvg twinkle={twinkle} />
          {inPhase2 ? (
            <div
              style={{
                position: "absolute",
                bottom: -14,
                transform: `scale(${stampScale}) rotate(-6deg)`,
                opacity: stampOpacity,
                backgroundColor: "#34A853",
                border: "8px solid #FFFFFF",
                borderRadius: 26,
                padding: "10px 32px",
                boxShadow: "0 14px 32px rgba(0,0,0,0.42)",
                fontFamily: comicFont,
                fontWeight: 900,
                fontSize: 48,
                color: "#FFFFFF",
                letterSpacing: "0.02em",
                whiteSpace: "nowrap",
              }}
            >
              {effect.stampText || "TRUE ENDING!"}
            </div>
          ) : null}
        </div>
      </AbsoluteFill>
    );
  }

  // --- PRESET 7: indo_flag_badge (wavy Merah Putih die-cut sticker + pride stamp) ---
  if (effect.preset === "indo_flag_badge") {
    const waveOffset = Math.sin(frame * 0.28) * 3.5;
    const stampScale = inPhase2
      ? interpolate(f2, [0, 6], [2.3, 1.0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.spring({ damping: 11, stiffness: 320 }),
        })
      : 0;
    const stampOpacity = inPhase2 ? Math.min(1, f2 / 2) : 0;
    const scaleFactor = (effect.size ?? 440) / 460;

    return (
      <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
        <div
          style={{
            position: "absolute",
            top: `${effect.yPercent ?? 54}%`,
            left: "50%",
            transform: `translate(-50%, -50%) scale(${enterScale * scaleFactor})`,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <IndoFlagBadgeSvg waveOffset={waveOffset} />
          {inPhase2 ? (
            <div
              style={{
                position: "absolute",
                bottom: -18,
                transform: `scale(${stampScale}) rotate(-7deg)`,
                opacity: stampOpacity,
                backgroundColor: "#EF4444",
                border: "8px solid #FFFFFF",
                borderRadius: 26,
                padding: "10px 32px",
                boxShadow: "0 14px 32px rgba(0,0,0,0.42)",
                fontFamily: comicFont,
                fontWeight: 900,
                fontSize: 48,
                color: "#FFFFFF",
                letterSpacing: "0.02em",
                whiteSpace: "nowrap",
              }}
            >
              {effect.stampText || "ADA INDO COY!"}
            </div>
          ) : null}
        </div>
      </AbsoluteFill>
    );
  }

  // --- PRESET 8: money_bag (chubby green $ bag sticker + comic badge) ---
  if (effect.preset === "money_bag") {
    const bouncePx = Math.sin(frame * 0.45) * 9;
    const badgeScale = inPhase2
      ? interpolate(f2, [0, 7], [0.2, 1.0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.spring({ damping: 10, stiffness: 280 }),
        })
      : 0;
    const scaleFactor = (effect.size ?? 400) / 420;

    return (
      <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
        <div
          style={{
            position: "absolute",
            top: `${effect.yPercent ?? 54}%`,
            left: "50%",
            transform: `translate(-50%, -50%) scale(${enterScale * scaleFactor})`,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <MoneyBagSvg bouncePx={bouncePx} />
          {inPhase2 && effect.badgeText ? (
            <div
              style={{
                position: "absolute",
                bottom: -10,
                transform: `scale(${badgeScale}) rotate(-5deg)`,
                backgroundColor: "#FFFFFF",
                border: "7px solid #1E293B",
                borderRadius: 26,
                padding: "10px 32px",
                boxShadow: "0 12px 26px rgba(0,0,0,0.32)",
                fontFamily: comicFont,
                fontWeight: 900,
                fontSize: 46,
                color: "#34A853",
                whiteSpace: "nowrap",
              }}
            >
              {effect.badgeText}
            </div>
          ) : null}
        </div>
      </AbsoluteFill>
    );
  }

  // --- PRESET 9: custom_asset (reusable cow-style pop + brick_wall/prop_snap for ANY PNG!) ---
  const assetSrc = effect.asset ? resolveSrc(effect.asset) : "";
  const customScale =
    effect.backdrop === "prop_snap" && inPhase2
      ? interpolate(f2, [0, 8], [1.0, 0.44], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        })
      : 1.0;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 21, opacity: exitProgress }}>
      {effect.backdrop === "brick_wall" ? (
        <BrickWallBackdrop slideProgress={backdropSlide} opacity={1} />
      ) : effect.backdrop === "prop_snap" ? (
        <GarageVaultPropBackdrop
          slideProgress={backdropSlide}
          floatDeg={inPhase2 ? Math.sin(f2 * 0.14) * 0.7 : 0}
          opacity={1}
          headerText={effect.badgeText || "HIGHLIGHT"}
          counterText=""
        />
      ) : null}

      {assetSrc ? (
        <div
          style={{
            position: "absolute",
            top: `${effect.yPercent ?? 44}%`,
            left: "50%",
            width: effect.size ?? 520,
            transform: `translate(-50%, -50%) scale(${enterScale * customScale})`,
            filter: "drop-shadow(0 16px 28px rgba(0,0,0,0.34))",
          }}
        >
          <CanvasImage
            src={assetSrc}
            style={{ width: "100%", height: "auto", display: "block" }}
          />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
