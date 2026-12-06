import { createTikTokStyleCaptions } from "@remotion/captions";
import type { CSSProperties, ReactNode } from "react";
import { useMemo } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

import type { Voice } from "../timeline";
import { C, EXPANDED, FONT } from "./brand";

/** True for the vertical cut. */
export function useVertical(): boolean {
  const { width, height } = useVideoConfig();
  return height > width;
}

/** A spring from 0 to 1 that starts at `delay` frames. */
export function useEnter(delay = 0, damping = 18): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping } });
}

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** The warm graphite page with the dot grid of the app and a soft copper light. */
export function Backdrop({ children }: { children?: ReactNode }) {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 90) * 4;
  return (
    <AbsoluteFill style={{ backgroundColor: C.background, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(${C.gridDot} 1.6px, transparent 1.6px)`,
          backgroundSize: "28px 28px",
          backgroundPosition: `${drift}px ${drift}px`,
          maskImage: "radial-gradient(ellipse 80% 70% at 50% 45%, black 30%, transparent 100%)",
        }}
      />
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 60% 45% at 50% 0%, oklch(0.76 0.14 58 / 0.13), transparent 70%)`,
        }}
      />
      {children}
    </AbsoluteFill>
  );
}

/** The "Tf" mark of the app header. */
export function Mark({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.22,
        background: C.primary,
        color: C.primaryForeground,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: FONT.heading,
        fontStretch: EXPANDED,
        fontWeight: 700,
        fontSize: size * 0.44,
        boxShadow: `0 ${size * 0.12}px ${size * 0.5}px oklch(0.76 0.14 58 / 0.35)`,
      }}
    >
      Tf
    </div>
  );
}

/** The small label at the top of a scene. */
export function SceneTitle({ text, step }: { text: string; step?: string }) {
  const vertical = useVertical();
  const enter = useEnter(4);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        opacity: enter,
        transform: `translateY(${(1 - enter) * -16}px)`,
        fontFamily: FONT.heading,
        fontStretch: EXPANDED,
        fontWeight: 700,
        fontSize: vertical ? 46 : 34,
        color: C.foreground,
        letterSpacing: "-0.01em",
      }}
    >
      {step ? (
        <span style={{ fontFamily: FONT.mono, fontSize: "0.7em", color: C.primary }}>{step}</span>
      ) : null}
      {text}
    </div>
  );
}

/** A window with a title bar, as the app would show in a desktop browser. */
export function Window({
  children,
  url,
  style,
  barHeight = 42,
}: {
  children: ReactNode;
  url?: string;
  style?: CSSProperties;
  barHeight?: number;
}) {
  return (
    <div
      style={{
        borderRadius: 16,
        overflow: "hidden",
        background: C.card,
        border: `1px solid ${C.border}`,
        boxShadow: "0 40px 100px rgb(0 0 0 / 0.55), 0 0 0 1px rgb(0 0 0 / 0.4)",
        display: "flex",
        flexDirection: "column",
        ...style,
      }}
    >
      <div
        style={{
          height: barHeight,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 9,
          padding: "0 18px",
          background: C.popover,
          borderBottom: `1px solid ${C.border}`,
          position: "relative",
        }}
      >
        {[C.destructive, C.primary, C.success].map((color) => (
          <span
            key={color}
            style={{ width: 13, height: 13, borderRadius: 7, background: color, opacity: 0.85 }}
          />
        ))}
        {url ? (
          <span
            style={{
              position: "absolute",
              left: "50%",
              transform: "translateX(-50%)",
              padding: "5px 18px",
              borderRadius: 8,
              background: C.muted,
              color: C.mutedForeground,
              fontFamily: FONT.sans,
              fontSize: barHeight * 0.4,
            }}
          >
            {url}
          </span>
        ) : null}
      </div>
      <div style={{ position: "relative", flex: 1, overflow: "hidden" }}>{children}</div>
    </div>
  );
}

/** The word captions of the narration. The spoken word lights up. */
export function Captions({ voice, leadFrames = 0 }: { voice: Voice; leadFrames?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useVertical();
  const { pages } = useMemo(
    () =>
      createTikTokStyleCaptions({
        captions: voice.captions,
        combineTokensWithinMilliseconds: vertical ? 900 : 1500,
      }),
    [voice.captions, vertical],
  );
  const ms = ((frame - leadFrames) / fps) * 1000;
  const page = pages.find((p) => ms >= p.startMs && ms < p.startMs + p.durationMs);
  if (!page) return null;
  const since = ms - page.startMs;
  const pop = interpolate(since, [0, 160], [0.94, 1], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: vertical ? 250 : 34,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: vertical ? 940 : 1500,
          padding: vertical ? "18px 30px" : "12px 28px",
          borderRadius: 18,
          background: "oklch(0.155 0.008 60 / 0.88)",
          border: `1px solid ${C.border}`,
          boxShadow: "0 18px 50px rgb(0 0 0 / 0.45)",
          fontFamily: FONT.sans,
          fontWeight: 600,
          fontSize: vertical ? 58 : 44,
          lineHeight: 1.25,
          textAlign: "center",
          color: C.mutedForeground,
          transform: `scale(${pop})`,
          whiteSpace: "pre-wrap",
        }}
      >
        {page.tokens.map((token) => {
          const active = ms >= token.fromMs && ms < token.toMs;
          const past = ms >= token.toMs;
          return (
            <span
              key={token.fromMs}
              style={{
                color: active ? C.primary : past ? C.foreground : C.mutedForeground,
                opacity: active || past ? 1 : 0.7,
              }}
            >
              {token.text}
            </span>
          );
        })}
      </div>
    </div>
  );
}
