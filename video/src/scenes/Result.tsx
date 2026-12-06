import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

import type { ApplyPlan, Voice } from "../../timeline";
import { C, EXPANDED, FONT, PROVIDER } from "../brand";
import { clamp, useVertical, Window } from "../components";
import { frameOfWord } from "../data";

/** The provider version that the recorded app pins (the app header shows it). */
const PROVIDER_VERSION = "1.13.0";

type Line = { at: number; text: string; color: string; bold?: boolean };

/** The terminal lines with the frame where each one shows. The last line lands on `boomAt`. */
function linesOf(plan: ApplyPlan, applyAt: number, boomAt: number): Line[] {
  const lines: Line[] = [
    { at: 2, text: "$ terraform init", color: C.foreground, bold: true },
    { at: 8, text: "Initializing provider plugins...", color: C.mutedForeground },
    { at: 12, text: `- Installing ${PROVIDER} v${PROVIDER_VERSION}...`, color: C.mutedForeground },
    { at: 18, text: "Terraform has been successfully initialized!", color: C.success },
    { at: applyAt, text: "$ terraform apply -auto-approve", color: C.foreground, bold: true },
  ];
  const start = applyAt + 6;
  const span = Math.max(1, boomAt - 2 - start);
  plan.resources.forEach((address, i) => {
    const at = start + Math.round((i / plan.resources.length) * span);
    lines.push({ at, text: `${address}: Creating...`, color: C.mutedForeground });
    lines.push({
      at: at + Math.max(1, Math.round(span / plan.resources.length / 2)),
      text: `${address}: Creation complete`,
      color: C.foreground,
    });
  });
  lines.push({
    at: boomAt,
    text: `Apply complete! Resources: ${plan.resources.length} added, 0 changed, 0 destroyed.`,
    color: C.success,
    bold: true,
  });
  return lines;
}

function first(plan: ApplyPlan, types: string[]): string | undefined {
  return plan.resources.find((r) => types.some((t) => r.startsWith(`${t}.`)));
}

export function Result({
  voice,
  plan,
  leadFrames,
  beatWord,
}: {
  voice: Voice;
  plan: ApplyPlan;
  leadFrames: number;
  beatWord: string;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useVertical();
  const applyAt = Math.max(22, frameOfWord(voice, "terraform", leadFrames) ?? leadFrames + 10);
  const boomAt = frameOfWord(voice, beatWord, leadFrames) ?? leadFrames + Math.round(fps * 2.4);
  const lines = linesOf(plan, applyAt, boomAt).filter((l) => frame >= l.at);
  const visible = vertical ? 15 : 12;
  const shown = lines.slice(-visible);

  const boom = spring({ frame: frame - boomAt, fps, config: { damping: 11, mass: 0.7 } });
  const flash = interpolate(frame, [boomAt, boomAt + 3, boomAt + 14], [0, 0.5, 0], clamp);
  const shake =
    frame >= boomAt && frame < boomAt + 8 ? Math.sin(frame * 3.1) * (8 - (frame - boomAt)) : 0;

  const cards = [
    { kind: "Project", address: "dokploy_project.main", name: plan.project, word: "project" },
    {
      kind: "App",
      address: first(plan, ["dokploy_application", "dokploy_compose"]),
      word: "app",
    },
    {
      kind: "Database",
      address: first(plan, [
        "dokploy_postgres",
        "dokploy_mysql",
        "dokploy_mariadb",
        "dokploy_mongo",
        "dokploy_redis",
        "dokploy_libsql",
      ]),
      word: "database",
    },
    { kind: "Domain", address: first(plan, ["dokploy_domain"]), word: "domain" },
  ].filter((c) => c.address !== undefined);

  const terminalShift = interpolate(boom, [0, 1], [0, vertical ? -40 : -60]);

  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: vertical ? 60 : 44,
        paddingBottom: vertical ? 320 : 110,
        transform: `translateX(${shake}px)`,
      }}
    >
      <Window
        url={`~/${plan.project}`}
        style={{
          width: vertical ? 1000 : 1320,
          transform: `translateY(${terminalShift}px)`,
        }}
      >
        <div
          style={{
            height: vertical ? 760 : 470,
            padding: "22px 30px",
            background: C.code,
            fontFamily: FONT.mono,
            fontSize: vertical ? 27 : 27,
            lineHeight: 1.45,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            overflow: "hidden",
          }}
        >
          {shown.map((line) => (
            <div
              key={`${line.at}-${line.text}`}
              style={{
                color: line.color,
                fontWeight: line.bold ? 700 : 400,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {line.text}
            </div>
          ))}
        </div>
      </Window>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: vertical ? "1fr 1fr" : `repeat(${cards.length}, 1fr)`,
          gap: 22,
          width: vertical ? 1000 : 1320,
          transform: `translateY(${terminalShift}px)`,
        }}
      >
        {cards.map((card, i) => {
          const at = Math.max(
            boomAt + 4 + i * 3,
            frameOfWord(voice, card.word, leadFrames) ?? boomAt + 4 + i * 6,
          );
          const enter = spring({ frame: frame - at, fps, config: { damping: 13 } });
          const pulse = 0.55 + 0.45 * Math.sin((frame - at) / 6);
          const [type, name] = (card.address ?? "").split(".");
          return (
            <div
              key={card.kind}
              style={{
                opacity: enter,
                transform: `translateY(${(1 - enter) * 30}px) scale(${0.9 + enter * 0.1})`,
                padding: "20px 24px",
                borderRadius: 18,
                background: C.card,
                border: `1px solid ${frame >= at ? "oklch(0.78 0.13 150 / 0.55)" : C.border}`,
                boxShadow: "0 20px 50px rgb(0 0 0 / 0.45)",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontFamily: FONT.sans,
                  fontSize: 24,
                  color: C.mutedForeground,
                }}
              >
                {card.kind}
                <span
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    color: C.success,
                    fontWeight: 700,
                    fontSize: 20,
                  }}
                >
                  <span
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      background: C.success,
                      boxShadow: `0 0 ${12 * pulse}px ${C.success}`,
                    }}
                  />
                  Live
                </span>
              </div>
              <div
                style={{
                  fontFamily: FONT.heading,
                  fontStretch: EXPANDED,
                  fontWeight: 700,
                  fontSize: 36,
                  color: C.foreground,
                }}
              >
                {card.name ?? name}
              </div>
              <div style={{ fontFamily: FONT.mono, fontSize: 19, color: C.gutter }}>{type}</div>
            </div>
          );
        })}
      </div>
      <AbsoluteFill style={{ background: C.primary, opacity: flash, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
}
