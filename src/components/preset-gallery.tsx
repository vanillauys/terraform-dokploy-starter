import { Check } from "lucide-react";
import { memo } from "react";

import { ElementTile, TILES, type TileKind } from "@/components/element-tile";
import type { Config } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { summarize } from "@/lib/summary";
import { cn } from "@/lib/utils";

/** The tiles of the blocks that a config holds, in a stable order. */
export function tilesOf(config: Config): TileKind[] {
  const kinds = new Set<TileKind>();
  for (const a of config.applications) kinds.add(a.source.type);
  for (const c of config.composes) kinds.add(c.source.type === "raw" ? "compose" : c.source.type);
  for (const d of config.databases) kinds.add(d.engine);
  if (config.backups.enabled && config.databases.some((d) => d.backup && d.engine !== "redis")) {
    kinds.add("backup");
  }
  for (const n of config.notifications) kinds.add(n.type);
  if (kinds.size === 0) kinds.add("project");
  return [...kinds];
}

const CARDS = PRESETS.map((preset) => ({
  preset,
  tiles: tilesOf(preset.config),
  resources: summarize(generate(preset.config)).resources,
}));

const MAX_TILES = 5;

const DELAYS = [
  "motion-delay-0",
  "motion-delay-0",
  "motion-delay-75",
  "motion-delay-75",
  "motion-delay-100",
  "motion-delay-100",
  "motion-delay-150",
  "motion-delay-150",
];

export const PresetGallery = memo(function PresetGallery({
  activeId,
  onSelect,
}: {
  activeId: string | undefined;
  onSelect: (id: string) => void;
}) {
  return (
    <section
      aria-labelledby="presets-title"
      data-testid="presets"
      className="@container flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="presets-title"
          className="font-heading text-lg font-semibold tracking-tight font-semi-expanded"
        >
          Start from a preset
        </h2>
        <p className="text-sm text-muted-foreground" data-testid="preset-status" aria-live="polite">
          {activeId === undefined
            ? "Custom config"
            : `Preset: ${PRESETS.find((p) => p.id === activeId)?.title ?? activeId}`}
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-2 @lg:grid-cols-2">
        {CARDS.map(({ preset, tiles, resources }, i) => {
          const active = preset.id === activeId;
          const shown = tiles.slice(0, MAX_TILES);
          const more = tiles.length - shown.length;
          return (
            <li
              key={preset.id}
              className={cn("motion-preset-slide-up-sm motion-duration-300", DELAYS[i])}
            >
              <button
                type="button"
                id={`preset-${preset.id}`}
                data-testid={`preset-${preset.id}`}
                aria-pressed={active}
                aria-describedby={`preset-${preset.id}-description`}
                onClick={() => onSelect(preset.id)}
                className={cn(
                  "group/preset flex h-full w-full flex-col gap-3 rounded-lg border bg-card p-3 text-left shadow-xs transition-all duration-200 outline-none hover:-translate-y-0.5 hover:border-ring hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0",
                  active && "border-primary bg-accent hover:border-primary",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span
                    className="flex min-w-0 items-center gap-1 overflow-hidden"
                    aria-hidden="true"
                  >
                    {shown.map((kind) => (
                      <ElementTile key={kind} kind={kind} size="sm" className="ring-2 ring-card" />
                    ))}
                    {more > 0 && (
                      <span className="flex size-6 items-center justify-center rounded-sm bg-muted text-xs font-medium text-muted-foreground ring-2 ring-card">
                        +{more}
                      </span>
                    )}
                  </span>
                  {active ? (
                    <span className="flex items-center gap-1 text-xs font-medium text-primary">
                      <Check aria-hidden="true" className="size-3.5" />
                      Active
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {resources} {resources === 1 ? "resource" : "resources"}
                    </span>
                  )}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{preset.title}</span>
                  <span
                    id={`preset-${preset.id}-description`}
                    className="text-xs text-muted-foreground"
                  >
                    {preset.description}
                    <span className="sr-only">
                      {" "}
                      Holds: {tiles.map((t) => TILES[t].name).join(", ")}.
                    </span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
});
