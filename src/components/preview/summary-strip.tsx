import type { ReactNode } from "react";

import type { Summary } from "@/lib/summary";

function Stat({
  value,
  one,
  many,
  testId,
}: {
  value: number;
  one: string;
  many: string;
  testId: string;
}) {
  return (
    <div className="flex items-baseline gap-1.5" data-testid={testId}>
      <dt className="sr-only">{many}</dt>
      <dd className="flex items-baseline gap-1.5">
        <span
          key={value}
          className="motion-preset-slide-up-sm font-heading text-xl font-semibold font-semi-expanded tabular-nums motion-duration-300"
        >
          {value}
        </span>
        <span className="text-sm text-muted-foreground">{value === 1 ? one : many}</span>
      </dd>
    </div>
  );
}

/** What the files create. It updates with each edit (goal gradient). */
export function SummaryStrip({ summary, actions }: { summary: Summary; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b bg-card px-4 py-3">
      <dl
        className="flex flex-wrap items-baseline gap-x-5 gap-y-1"
        aria-label="What the files create"
      >
        <Stat
          value={summary.resources}
          one="resource"
          many="resources"
          testId="summary-resources"
        />
        <Stat
          value={summary.variables}
          one="variable"
          many="variables"
          testId="summary-variables"
        />
        <Stat value={summary.secrets} one="secret" many="secrets" testId="summary-secrets" />
      </dl>
      {actions}
    </div>
  );
}
