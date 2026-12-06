import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import type { Voice } from "../../timeline";
import { C, EXPANDED, FONT, PROVIDER } from "../brand";
import { clamp, useEnter, useVertical, Window } from "../components";
import { frameOfWord } from "../data";

const SNIPPET = `terraform {
  required_providers {
    dokploy = {
      source = "${PROVIDER}"
    }
  }
}`;

/** A small HCL highlighter with the colors of the app. */
function highlight(text: string) {
  return text.split(/("[^"]*"?)/).map((part, i) => {
    const color = part.startsWith('"')
      ? C.success
      : /^\s*(terraform|required_providers|dokploy|source)/.test(part)
        ? C.primary
        : C.foreground;
    return (
      // The parts never move, so the index is a stable key.
      <span key={i} style={{ color }}>
        {part}
      </span>
    );
  });
}

export function Turn({ voice, question }: { voice: Voice; question: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useVertical();
  const askAt = frameOfWord(voice, "but") ?? Math.round(fps * 4);
  const typeEnd = Math.min(askAt - 10, Math.round(fps * 3.2));
  const chars = Math.round(interpolate(frame, [8, typeEnd], [0, SNIPPET.length], clamp));
  const ask = interpolate(frame, [askAt - 4, askAt + 10], [0, 1], clamp);
  const enter = useEnter(0);
  const caret = Math.floor(frame / 15) % 2 === 0 && chars < SNIPPET.length;

  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        paddingBottom: vertical ? 300 : 90,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: vertical ? 50 : 44,
          opacity: 1 - ask * 0.75,
          filter: `blur(${ask * 6}px)`,
          transform: `scale(${(0.94 + enter * 0.06) * (1 - ask * 0.05)})`,
        }}
      >
        <div
          style={{
            fontFamily: FONT.heading,
            fontStretch: EXPANDED,
            fontWeight: 800,
            fontSize: vertical ? 76 : 70,
            color: C.foreground,
            textAlign: "center",
            letterSpacing: "-0.02em",
            lineHeight: 1.05,
          }}
        >
          Your Dokploy server,{vertical ? <br /> : " "}
          <span style={{ color: C.primary }}>as code.</span>
        </div>
        <Window style={{ width: vertical ? 940 : 900 }}>
          <pre
            style={{
              margin: 0,
              padding: "28px 34px",
              minHeight: vertical ? 380 : 330,
              background: C.code,
              fontFamily: FONT.mono,
              fontSize: vertical ? 36 : 34,
              lineHeight: 1.4,
            }}
          >
            {highlight(SNIPPET.slice(0, chars))}
            <span style={{ color: C.primary, opacity: caret ? 1 : 0 }}>▍</span>
          </pre>
        </Window>
        <div
          style={{ fontFamily: FONT.mono, fontSize: vertical ? 32 : 28, color: C.mutedForeground }}
        >
          The Terraform provider <span style={{ color: C.foreground }}>{PROVIDER}</span>
        </div>
      </div>
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          paddingBottom: vertical ? 300 : 90,
          opacity: ask,
        }}
      >
        <div
          style={{
            maxWidth: vertical ? 960 : 1500,
            fontFamily: FONT.heading,
            fontStretch: EXPANDED,
            fontWeight: 800,
            fontSize: vertical ? 110 : 116,
            lineHeight: 1.02,
            letterSpacing: "-0.025em",
            textAlign: "center",
            color: C.foreground,
            transform: `translateY(${(1 - ask) * 30}px)`,
            textShadow: "0 10px 50px rgb(0 0 0 / 0.6)",
          }}
        >
          {question.replace(/Terraform\?$/, "")}
          <span style={{ color: C.primary }}>Terraform?</span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
