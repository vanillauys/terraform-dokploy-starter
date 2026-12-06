import { FileCode2, FileKey2, FileText } from "lucide-react";
import { memo } from "react";

import { cn } from "@/lib/utils";

export interface FileEntry {
  path: string;
  lines: number;
  changed: boolean;
}

function iconOf(path: string) {
  if (path.endsWith(".tf")) return FileCode2;
  if (path.endsWith(".md")) return FileText;
  return FileKey2;
}

/**
 * The generated files, like the file tree of an editor. A click opens the file in the code view.
 * A dot marks each file that the last edit changed.
 */
export const FileList = memo(function FileList({
  entries,
  active,
  onOpen,
  touch = false,
}: {
  entries: FileEntry[];
  active: string | undefined;
  onOpen: (path: string) => void;
  /** Taller rows for a touch screen. */
  touch?: boolean;
}) {
  return (
    <nav aria-labelledby="files-title" data-testid="file-list" className="flex flex-col gap-1">
      <h2
        id="files-title"
        className="flex items-baseline justify-between px-2 pb-1 text-xs font-medium text-muted-foreground"
      >
        Files
        <span className="font-mono tabular-nums">{entries.length}</span>
      </h2>
      <ul className="flex flex-col">
        {entries.map((entry, i) => {
          const Icon = iconOf(entry.path);
          const current = entry.path === active;
          return (
            <li
              key={entry.path}
              className={cn(
                i > 0 && !entry.path.endsWith(".tf") && entries[i - 1]?.path.endsWith(".tf")
                  ? "mt-2 border-t pt-2"
                  : undefined,
              )}
            >
              <button
                type="button"
                onClick={() => onOpen(entry.path)}
                aria-current={current ? "true" : undefined}
                aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
                data-testid={`file-tab-${entry.path}`}
                data-changed={entry.changed || undefined}
                className={cn(
                  "group/file flex w-full items-center gap-2.5 rounded-md px-2 text-left text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                  touch ? "h-11" : "h-8",
                  current && "bg-accent text-accent-foreground hover:bg-accent",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0",
                    current ? "text-primary" : "text-muted-foreground",
                  )}
                />
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{entry.path}</span>
                {entry.changed && (
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 motion-preset-pop rounded-full bg-primary"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums"
                >
                  {entry.lines}
                </span>
                <span className="sr-only">
                  {entry.lines} {entry.lines === 1 ? "line" : "lines"}
                  {entry.changed ? ", changed by the last edit" : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
});
