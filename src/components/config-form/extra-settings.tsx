import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import type { ExtraUpdate } from "@/components/resources/extra-form";
import { FormSkeleton } from "@/components/resources/form-skeleton";
import type { Attributes } from "@/lib/resources/model";
import type { PresetObjectKind } from "@/lib/resources/preset-objects";
import { cn } from "@/lib/utils";

const ExtraForm = lazy(() =>
  import("@/components/resources/extra-form").then((m) => ({ default: m.ExtraForm })),
);

/**
 * "More settings" of a preset object: the attributes of its block that the preset form does not
 * manage. It stays collapsed, and the form loads on the first open.
 */
export function ExtraSettings({
  id,
  owner,
  type,
  preset,
  value,
  update,
  label = "More settings",
}: {
  /** The start of each id, for example `applications-0-extra`. */
  id: string;
  owner: string;
  type: string;
  preset: PresetObjectKind;
  value: Attributes | undefined;
  update: ExtraUpdate;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const count = Object.keys(value ?? {}).length;
  return (
    <div className="rounded-lg border border-dashed sm:col-span-2" data-testid={`${id}-settings`}>
      <button
        type="button"
        id={`${id}-toggle`}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => {
          setOpen(!open);
          setVisited(true);
        }}
        data-testid={`${id}-toggle`}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <SlidersHorizontal aria-hidden="true" className="size-4 text-muted-foreground" />
        <span className="font-medium">{label}</span>
        <code className="hidden truncate text-xs text-muted-foreground sm:inline">{type}</code>
        {count > 0 && (
          <span
            className="rounded-full bg-primary px-1.5 font-mono text-xs text-primary-foreground tabular-nums"
            data-testid={`${id}-count`}
          >
            {count}
            <span className="sr-only"> set</span>
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        id={`${id}-body`}
        hidden={!open}
        className="motion-preset-fade border-t border-dashed px-3 pt-3 pb-4 motion-duration-200"
      >
        {visited && (
          <Suspense fallback={<FormSkeleton />}>
            <ExtraForm
              prefix={id}
              owner={owner}
              type={type}
              preset={preset}
              value={value}
              update={update}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}
