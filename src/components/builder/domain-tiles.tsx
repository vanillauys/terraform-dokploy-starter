import { Check, CircleAlert, Plus } from "lucide-react";
import { memo } from "react";

import { ElementTile } from "@/components/element-tile";
import { TabsList, TabsTile } from "@/components/ui/tabs";
import { useInvalidDomains } from "@/hooks/use-field-errors";
import { DOMAINS, type DomainId, type DomainStatus } from "@/lib/domains";
import { cn } from "@/lib/utils";

type Statuses = Record<DomainId, DomainStatus>;

/** The mark at the top right of a tile: an error, a filled part, or a part to add. */
function Mark({ invalid, filled }: { invalid: boolean; filled: boolean }) {
  if (invalid) {
    return (
      <span
        aria-hidden="true"
        className="flex size-6 motion-preset-pop items-center justify-center rounded-full bg-destructive text-primary-foreground"
        data-mark="invalid"
      >
        <CircleAlert className="size-4" />
      </span>
    );
  }
  if (filled) {
    return (
      <span
        aria-hidden="true"
        className="flex size-6 motion-preset-pop items-center justify-center rounded-full bg-primary text-primary-foreground"
        data-mark="filled"
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex size-6 items-center justify-center rounded-full border border-dashed text-muted-foreground transition-colors group-hover/tile:border-ring group-hover/tile:text-foreground"
      data-mark="empty"
    >
      <Plus className="size-3.5" />
    </span>
  );
}

/**
 * The row of part tiles: a tab list. One click opens the panel of that part (Hick's law: one part
 * at a time). Each tile shows the status of its part, so the row shows the progress of the build.
 */
export const DomainTiles = memo(function DomainTiles({
  status,
  marked,
  onActivate,
}: {
  status: Statuses;
  /** The parts that the generator reports an error for, for example in an extra resource. */
  marked: ReadonlySet<DomainId>;
  /** Runs on each click, also on the active tile, so that a click from Code mode opens the builder. */
  onActivate: (id: DomainId) => void;
}) {
  const invalid = useInvalidDomains();
  return (
    <TabsList variant="tiles" aria-label="Parts of the build" activateOnFocus>
      {DOMAINS.map((d) => {
        const s = status[d.id];
        const bad = invalid.has(d.id) || marked.has(d.id);
        return (
          <TabsTile
            key={d.id}
            value={d.id}
            id={`domain-tab-${d.id}`}
            data-testid={`tile-${d.id}`}
            data-filled={s.filled || undefined}
            data-invalid={bad || undefined}
            onClick={() => onActivate(d.id)}
          >
            <span className="flex items-start justify-between gap-2">
              <ElementTile kind={d.tile} size="lg" />
              <Mark invalid={bad} filled={s.filled} />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span
                aria-hidden="true"
                className="font-mono text-xs text-muted-foreground group-data-active/tile:text-primary"
              >
                .{d.method}()
              </span>
              <span className="font-heading text-base leading-tight font-semibold font-semi-expanded">
                {d.label}
              </span>
              <span
                className={cn(
                  "truncate text-sm tabular-nums",
                  bad ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {bad ? (
                  <>
                    <span className="sr-only">{s.text}, </span>
                    Check a field
                  </>
                ) : (
                  s.text
                )}
              </span>
            </span>
          </TabsTile>
        );
      })}
    </TabsList>
  );
});

/**
 * The build as a line of builder code, for example `Dokploy.builder().project("shop").services(3)`.
 * Each part that adds blocks lights up. The tiles hold the same facts, so screen readers skip it.
 */
export const BuilderChain = memo(function BuilderChain({
  status,
  active,
}: {
  status: Statuses;
  active: DomainId;
}) {
  return (
    <p
      aria-hidden="true"
      className="hidden min-w-0 flex-1 overflow-hidden mask-r-from-85% font-mono text-xs whitespace-nowrap text-muted-foreground @xl/builder:block"
      data-testid="builder-chain"
    >
      <span className="text-foreground">Dokploy</span>.builder()
      {DOMAINS.map((d) => {
        const s = status[d.id];
        return (
          <span
            key={d.id}
            className={cn(
              "transition-colors duration-300",
              s.filled ? "text-foreground" : "opacity-50",
              d.id === active && "underline decoration-primary decoration-2 underline-offset-4",
            )}
          >
            .<span className={cn(s.filled && "text-primary")}>{d.method}</span>(
            <span key={s.arg} className="motion-preset-fade motion-duration-300">
              {s.arg}
            </span>
            )
          </span>
        );
      })}
      <span className="text-foreground">.build()</span>
    </p>
  );
});
