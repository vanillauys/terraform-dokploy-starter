import { LoaderCircle } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";

const ROWS = [72, 56, 64, 80, 60, 48, 68, 52];

/**
 * The file list while the provider schema loads for a config with extra resources. The files
 * without the extras would be wrong, so the list waits. The rows have the size of the real rows.
 */
export function FilesPending({ count, touch = false }: { count: number; touch?: boolean }) {
  return (
    <div className="flex flex-col gap-1" data-testid="files-pending">
      <output className="flex items-center gap-2 px-2 pb-1 text-xs font-medium text-muted-foreground">
        <LoaderCircle
          aria-hidden="true"
          className="size-3.5 animate-spin motion-reduce:animate-none"
        />
        Loading the provider schema
      </output>
      <ul className="flex flex-col" aria-hidden="true">
        {ROWS.slice(0, Math.max(4, Math.min(count, ROWS.length))).map((w, i) => (
          <li
            key={w}
            className={
              touch ? "flex h-11 items-center gap-2.5 px-2" : "flex h-8 items-center gap-2.5 px-2"
            }
          >
            <Skeleton className="size-4" />
            <Skeleton className={i % 2 === 0 ? "h-3 w-28" : "h-3 w-20"} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The live preview while the provider schema loads: the frame of the code pane with skeleton lines. */
export function PreviewPending() {
  return (
    <section
      aria-labelledby="pending-title"
      data-testid="preview-pending"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="flex min-h-12 items-center gap-2 border-b px-3 py-1.5">
        <h2 id="pending-title" className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
          <output>Loading the provider schema for the extra resources</output>
        </h2>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 bg-code px-6 py-4" aria-hidden="true">
        {ROWS.map((w, i) => (
          <Skeleton
            key={w}
            className={i % 3 === 0 ? "h-3 w-1/2" : i % 3 === 1 ? "h-3 w-2/3" : "h-3 w-1/3"}
          />
        ))}
      </div>
      <div className="flex min-h-9 items-center border-t px-4 py-2 text-xs text-muted-foreground">
        The files wait for the schema, so they never leave out your resources.
      </div>
    </section>
  );
}
