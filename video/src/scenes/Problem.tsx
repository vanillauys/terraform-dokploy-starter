import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import type { Voice } from "../../timeline";
import { C, EXPANDED, FONT } from "../brand";
import { clamp, useEnter, useVertical } from "../components";
import { frameOfWord } from "../data";

/** The manual steps. `word` ties a step to a word of the narration. */
const STEPS = [
  { label: "Create the project", word: "project" },
  { label: "Add the environments", word: "environments" },
  { label: "Create the application", word: "app" },
  { label: "Connect the Git provider" },
  { label: "Add the domain and HTTPS", word: "domain" },
  { label: "Create the database", word: "database" },
  { label: "Set up S3 backups", word: "backups" },
  { label: "Copy the env vars" },
  { label: "Paste the secrets", word: "secrets" },
  { label: "Wire the notifications" },
] as const;

const CLICKS = 40;

export function Problem({ voice }: { voice: Voice }) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const vertical = useVertical();

  // The first word "Project," of the list starts after "A new project." So skip the first match.
  const listStart = frameOfWord(voice, "again") ?? Math.round(fps * 3);
  const listWords = voice.captions.filter((c) => c.startMs / 1000 > listStart / fps);
  const appear = STEPS.map((step) => {
    const hit =
      "word" in step
        ? listWords.find((c) => c.text.trim().toLowerCase().startsWith(step.word))
        : undefined;
    return hit ? Math.round((hit.startMs / 1000) * fps) : null;
  });
  // A step without a word appears halfway between its neighbours.
  const times = appear.map((t, i) => {
    if (t !== null) return t;
    const before = appear.slice(0, i).findLast((x) => x !== null) ?? listStart;
    const after = appear.slice(i + 1).find((x) => x !== null) ?? before + fps;
    return Math.round((before + after) / 2);
  });
  const done = times.filter((t) => frame >= t + 6).length;
  const lastStep = times.at(-1) ?? listStart;
  const clicks = Math.round(interpolate(frame, [listStart, lastStep + 10], [0, CLICKS], clamp));
  // The counter climbs from #1 to #4 while the first sentences play.
  const project = 1 + Math.min(3, Math.floor((3 * frame) / Math.max(1, listStart - 6)));
  const sameFrame = frameOfWord(voice, "same") ?? lastStep;
  const stress = interpolate(frame, [sameFrame, sameFrame + 8], [0, 1], clamp);
  const fade = interpolate(frame, [durationInFrames - 20, durationInFrames], [1, 0.4], clamp);
  const enter = useEnter(0);

  const counter = (
    <div style={{ display: "flex", flexDirection: "column", gap: vertical ? 18 : 26 }}>
      <div
        style={{
          fontFamily: FONT.mono,
          fontSize: vertical ? 30 : 26,
          color: C.mutedForeground,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        Dokploy, by hand
      </div>
      <div
        style={{
          fontFamily: FONT.heading,
          fontStretch: EXPANDED,
          fontWeight: 800,
          fontSize: vertical ? 120 : 132,
          lineHeight: 0.95,
          color: C.foreground,
          letterSpacing: "-0.02em",
        }}
      >
        Project{" "}
        <span
          key={project}
          style={{
            color: C.primary,
            display: "inline-block",
          }}
        >
          #{project}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 18,
          fontFamily: FONT.mono,
          fontSize: vertical ? 44 : 40,
          color: stress > 0 ? C.destructive : C.mutedForeground,
          transform: `scale(${1 + stress * 0.06})`,
          transformOrigin: "left center",
        }}
      >
        <span style={{ fontWeight: 700, fontSize: "1.5em", color: C.foreground }}>
          {String(clicks).padStart(2, "0")}
        </span>
        clicks, again
      </div>
    </div>
  );

  const list = (
    <div
      style={{
        width: vertical ? 920 : 760,
        padding: "26px 30px",
        borderRadius: 20,
        background: C.card,
        border: `1px solid ${C.border}`,
        boxShadow: "0 30px 80px rgb(0 0 0 / 0.5)",
        display: "flex",
        flexDirection: "column",
        gap: vertical ? 14 : 10,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontFamily: FONT.mono,
          fontSize: 22,
          color: C.mutedForeground,
          marginBottom: 6,
        }}
      >
        <span>setup-checklist.txt</span>
        <span>
          {done}/{STEPS.length}
        </span>
      </div>
      {STEPS.map((step, i) => {
        const t = times[i] ?? 0;
        const show = interpolate(frame, [t - 4, t + 4], [0, 1], clamp);
        const checked = frame >= t + 6;
        return (
          <div
            key={step.label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              opacity: 0.25 + show * 0.75,
              transform: `translateX(${(1 - show) * 24}px)`,
              fontFamily: FONT.sans,
              fontSize: vertical ? 38 : 31,
              color: checked ? C.foreground : C.mutedForeground,
            }}
          >
            <span
              style={{
                width: vertical ? 36 : 30,
                height: vertical ? 36 : 30,
                borderRadius: 8,
                border: `2px solid ${checked ? C.primary : C.input}`,
                background: checked ? C.primary : "transparent",
                color: C.primaryForeground,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "0.7em",
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {checked ? "✓" : ""}
            </span>
            {step.label}
          </div>
        );
      })}
    </div>
  );

  return (
    <AbsoluteFill
      style={{
        opacity: fade * enter,
        display: "flex",
        flexDirection: vertical ? "column" : "row",
        alignItems: "center",
        justifyContent: "center",
        gap: vertical ? 70 : 120,
        paddingBottom: vertical ? 360 : 110,
      }}
    >
      {counter}
      {list}
    </AbsoluteFill>
  );
}
