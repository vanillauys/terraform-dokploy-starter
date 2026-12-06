import { Check } from "lucide-react";
import { useRef } from "react";

import { ElementTile, TILES, type TileKind } from "@/components/element-tile";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Config } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { summarize } from "@/lib/summary";
import { cn } from "@/lib/utils";

/** The tiles of the blocks that a config holds, in a stable order. */
function tilesOf(config: Config): TileKind[] {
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

/** The 8 presets in a dialog. A choice loads the preset and closes the dialog. */
export function PresetDialog({
  open,
  onOpenChange,
  activeId,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeId: string | undefined;
  onSelect: (id: string) => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="presets" initialFocus={activeId ? active : first}>
        <DialogHeader>
          <DialogTitle>Start from a preset</DialogTitle>
          <DialogDescription data-testid="preset-dialog-status">
            {activeId === undefined
              ? "Now: a custom config. A preset replaces it. The back button of the browser gives it back."
              : `Now: ${PRESETS.find((p) => p.id === activeId)?.title ?? activeId}. A preset replaces the config.`}
          </DialogDescription>
        </DialogHeader>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="Presets">
          {CARDS.map(({ preset, tiles, resources }, i) => {
            const isActive = preset.id === activeId;
            const shown = tiles.slice(0, MAX_TILES);
            const more = tiles.length - shown.length;
            return (
              <li
                key={preset.id}
                className={cn("motion-preset-slide-up-sm motion-duration-300", DELAYS[i])}
              >
                <button
                  ref={isActive ? active : i === 0 ? first : undefined}
                  type="button"
                  id={`preset-${preset.id}`}
                  data-testid={`preset-${preset.id}`}
                  aria-pressed={isActive}
                  aria-describedby={`preset-${preset.id}-description`}
                  onClick={() => onSelect(preset.id)}
                  className={cn(
                    "group/preset flex h-full w-full flex-col gap-3 rounded-lg border bg-card p-3 text-left shadow-xs transition-all duration-200 outline-none hover:-translate-y-0.5 hover:border-ring hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0",
                    isActive && "border-primary bg-accent hover:border-primary",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span
                      className="flex min-w-0 items-center gap-1 overflow-hidden"
                      aria-hidden="true"
                    >
                      {shown.map((kind) => (
                        <ElementTile
                          key={kind}
                          kind={kind}
                          size="sm"
                          className="ring-2 ring-card"
                        />
                      ))}
                      {more > 0 && (
                        <span className="flex size-6 items-center justify-center rounded-sm bg-muted text-xs font-medium text-muted-foreground ring-2 ring-card">
                          +{more}
                        </span>
                      )}
                    </span>
                    {isActive ? (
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
      </DialogContent>
    </Dialog>
  );
}
