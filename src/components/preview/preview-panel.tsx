import { Check, Copy, FileCode2, TriangleAlert } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { HighlighterCore } from "shiki/core";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { GeneratedFile } from "@/lib/generator";
import { loadHighlighter } from "@/lib/highlight";
import { changedLines, formatBytes } from "@/lib/summary";

import { CodeView } from "./code-view";

export type CopyState = "idle" | "copied" | "failed";

export function codeRegionId(path: string): string {
  return `code-${path.replaceAll(/[^a-z0-9]+/gi, "-")}`;
}

/** Loads shiki once. Until it is ready, or when it fails, the preview shows plain text. */
function useHighlighter(): HighlighterCore | undefined {
  const [hl, setHl] = useState<HighlighterCore | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadHighlighter().then(
      (h) => live && setHl(h),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  return hl;
}

/** Keeps the previous files, so that the view can mark the lines that the last edit changed. */
function useChangedLines(files: GeneratedFile[]): Map<string, Set<number>> {
  const [state, setState] = useState(() => ({ files, changed: new Map<string, Set<number>>() }));
  if (state.files !== files) {
    const before = new Map(state.files.map((f) => [f.path, f.content]));
    const changed = new Map(
      files.map((f) => [f.path, changedLines(before.get(f.path) ?? "", f.content)]),
    );
    setState({ files, changed });
  }
  return state.changed;
}

export function PreviewPanel({
  files,
  active,
  onActiveChange,
  copyState,
  onCopy,
  header,
  footer,
}: {
  files: GeneratedFile[];
  active: GeneratedFile;
  onActiveChange: (path: string) => void;
  copyState: CopyState;
  onCopy: () => void;
  header: ReactNode;
  footer?: ReactNode;
}) {
  const highlighter = useHighlighter();
  const changed = useChangedLines(files);
  const lines = active.content.replace(/\n$/, "").split("\n").length;
  const bytes = new TextEncoder().encode(active.content).length;
  const regionId = codeRegionId(active.path);

  return (
    <section
      aria-labelledby="preview-title"
      data-testid="preview"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <h2 id="preview-title" className="sr-only">
        Generated files
      </h2>
      {header}
      <Tabs
        value={active.path}
        onValueChange={(value) => {
          const next = files.find((f) => f.path === value);
          if (next) onActiveChange(next.path);
        }}
        flush
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex items-start gap-2 border-b px-2 py-1.5">
          <div className="scrollbar-none min-w-0 flex-1 overflow-x-auto overflow-y-hidden pb-1.5">
            <TabsList variant="line" wrap aria-label="Files">
              {files.map((f, i) => (
                <TabsTrigger
                  key={f.path}
                  value={f.path}
                  id={`file-tab-${codeRegionId(f.path)}`}
                  data-testid={`file-tab-${f.path}`}
                  aria-controls={codeRegionId(f.path)}
                  aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
                >
                  {f.path}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <Button
            variant={copyState === "copied" ? "secondary" : "ghost"}
            size="sm"
            onClick={onCopy}
            aria-keyshortcuts="c"
            data-testid="copy-file"
            aria-label={`Copy ${active.path}`}
          >
            {copyState === "copied" ? (
              <Check
                aria-hidden="true"
                data-icon="inline-start"
                className="motion-preset-pop text-success"
              />
            ) : copyState === "failed" ? (
              <TriangleAlert aria-hidden="true" data-icon="inline-start" />
            ) : (
              <Copy aria-hidden="true" data-icon="inline-start" />
            )}
            <span aria-hidden="true">
              {copyState === "copied"
                ? "Copied"
                : copyState === "failed"
                  ? "Select and copy"
                  : "Copy"}
            </span>
            <Kbd aria-hidden="true" className="max-sm:hidden">
              C
            </Kbd>
          </Button>
        </div>
        <div
          id={regionId}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A section would add a second landmark heading level here.
          role="region"
          aria-label={`Contents of ${active.path}`}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scroll region must take the focus, so that keyboard users can scroll it.
          tabIndex={0}
          data-testid="code-region"
          className="min-h-0 flex-1 overflow-auto bg-code outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          <CodeView
            path={active.path}
            content={active.content}
            changed={changed.get(active.path) ?? new Set()}
            highlighter={highlighter}
          />
        </div>
        <div className="flex items-center justify-between gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <FileCode2 aria-hidden="true" className="size-3.5" />
            <span data-testid="file-stats">
              {active.path} · {lines} {lines === 1 ? "line" : "lines"} · {formatBytes(bytes)}
            </span>
          </span>
          {copyState === "failed" && (
            <span role="alert" className="text-destructive">
              The clipboard is blocked. The text is selected: press Ctrl+C.
            </span>
          )}
        </div>
      </Tabs>
      {footer}
    </section>
  );
}
