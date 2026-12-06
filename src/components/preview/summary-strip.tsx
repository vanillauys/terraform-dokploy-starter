import { memo } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import type { Summary } from "@/lib/summary";

const STATS = [
  { key: "resources", label: "Resources" },
  { key: "variables", label: "Variables" },
  { key: "secrets", label: "Secrets" },
] as const;

/** What the files create. It updates with each edit (goal gradient). */
export const SummaryStrip = memo(function SummaryStrip({
  summary,
  pending = false,
}: {
  summary: Summary;
  /** True while the files wait for the provider schema. */
  pending?: boolean;
}) {
  return (
    <dl className="grid grid-cols-3 divide-x border-t" aria-label="What the files create">
      {STATS.map(({ key, label }) => (
        <div key={key} className="flex flex-col gap-1 px-4 py-3" data-testid={`summary-${key}`}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          {pending ? (
            <dd className="flex h-5 items-center">
              <Skeleton className="h-4 w-8" />
              <span className="sr-only">Loading</span>
            </dd>
          ) : (
            <dd
              key={summary[key]}
              className="motion-preset-slide-up-sm font-heading text-xl leading-none font-semibold font-semi-expanded tabular-nums motion-duration-300"
            >
              {summary[key]}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
});
