import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

import { C, EXPANDED, FONT, PROVIDER, REPO, SITE } from "../brand";
import { clamp, Mark, useEnter, useVertical } from "../components";

const FACTS = [
  "10 presets",
  "51 resources · 47 data sources",
  "Passes terraform validate",
  "Secrets stay out of the state",
];

/** The call to action. With `short`, it shows only the mark, the name, and the URL. */
export function Cta({ short = false }: { short?: boolean }) {
  const frame = useCurrentFrame();
  const vertical = useVertical();
  const mark = useEnter(0, 12);
  const name = useEnter(6);
  const url = useEnter(14);
  const facts = useEnter(24);
  const links = useEnter(34);
  const sweep = interpolate(frame, [18, 48], [-30, 130], clamp);

  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: vertical ? 46 : 34,
        paddingBottom: short ? 0 : vertical ? 300 : 110,
        textAlign: "center",
      }}
    >
      <div style={{ transform: `scale(${mark}) rotate(${(1 - mark) * -12}deg)` }}>
        <Mark size={vertical ? 150 : 128} />
      </div>
      <div
        style={{
          opacity: name,
          transform: `translateY(${(1 - name) * 20}px)`,
          fontFamily: FONT.heading,
          fontStretch: EXPANDED,
          fontWeight: 800,
          fontSize: vertical ? 96 : 100,
          letterSpacing: "-0.02em",
          color: C.foreground,
          lineHeight: 1,
        }}
      >
        Dokploy Starter
      </div>
      <div
        style={{
          opacity: url,
          transform: `translateY(${(1 - url) * 20}px)`,
          padding: vertical ? "18px 34px" : "16px 36px",
          borderRadius: 999,
          fontFamily: FONT.mono,
          fontWeight: 700,
          fontSize: vertical ? 50 : 54,
          color: C.primaryForeground,
          background: `linear-gradient(100deg, ${C.primary} ${sweep - 30}%, oklch(0.86 0.12 70) ${sweep}%, ${C.primary} ${sweep + 30}%)`,
          boxShadow: "0 18px 60px oklch(0.76 0.14 58 / 0.35)",
        }}
      >
        {SITE}
      </div>
      {short ? null : (
        <>
          <div
            style={{
              opacity: facts,
              fontFamily: FONT.sans,
              fontSize: vertical ? 40 : 38,
              color: C.foreground,
            }}
          >
            Free, open source, runs in your browser.
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 14,
              maxWidth: vertical ? 960 : 1500,
              opacity: facts,
              transform: `translateY(${(1 - facts) * 16}px)`,
            }}
          >
            {FACTS.map((fact) => (
              <span
                key={fact}
                style={{
                  padding: "10px 20px",
                  borderRadius: 999,
                  border: `1px solid ${C.border}`,
                  background: C.card,
                  fontFamily: FONT.sans,
                  fontSize: vertical ? 30 : 26,
                  color: C.mutedForeground,
                }}
              >
                {fact}
              </span>
            ))}
          </div>
          <div
            style={{
              opacity: links,
              display: "flex",
              flexDirection: vertical ? "column" : "row",
              gap: vertical ? 12 : 40,
              fontFamily: FONT.mono,
              fontSize: vertical ? 28 : 26,
              color: C.mutedForeground,
            }}
          >
            <span>{REPO}</span>
            <span>
              Provider: <span style={{ color: C.foreground }}>{PROVIDER}</span>
            </span>
            <span>MIT</span>
          </div>
        </>
      )}
    </AbsoluteFill>
  );
}
