import { Check, Copy, FileCode2, TriangleAlert } from "lucide-react";
import { memo, startTransition, useEffect, useState } from "react";
import type { HighlighterCore } from "shiki/core";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { GeneratedFile } from "@/lib/generator";
import { loadHighlighter } from "@/lib/highlight";
import { formatBytes } from "@/lib/summary";
import { cn } from "@/lib/utils";

import { CodeView } from "./code-view";

export type CopyState = "idle" | "copied" | "failed";

export function codeRegionId(path: string): string {
  return `code-${path.replaceAll(/[^a-z0-9]+/gi, "-")}`;
}

/** Loads shiki once. Until it is ready, or when it fails, the code shows as plain text. */
function useHighlighter(): HighlighterCore | undefined {
  const [hl, setHl] = useState<HighlighterCore | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadHighlighter().then(
      // The first highlight is slow. A transition lets a key press go first.
      (h) => live && startTransition(() => setHl(h)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  return hl;
}

/** The compact file picker of the live preview. `paths` holds one path on each line. */
const FilePicker = memo(function FilePicker({
  paths,
  value,
  onChange,
}: {
  paths: string;
  value: string;
  onChange: (path: string) => void;
}) {
  const list = paths.split("\n");
  return (
    <Select
      items={list.map((p) => ({ value: p, label: p }))}
      value={value}
      onValueChange={(next) => {
        const picked = list.find((p) => p === next);
        if (picked) onChange(picked);
      }}
    >
      <SelectTrigger
        id="preview-file"
        aria-label="File"
        size="sm"
        className="min-w-0"
        data-testid="preview-file"
      >
        <FileCode2 aria-hidden="true" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {list.map((p) => (
          <SelectItem key={p} value={p}>
            {p}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
});

/**
 * One generated file with line numbers, the changed lines, and the copy button.
 *
 * - `preview`: the live code in the side column, with a compact file picker.
 * - `full`: the Code mode of the main area. The file list is beside it.
 */
export const CodePane = memo(function CodePane({
  variant,
  file,
  paths,
  changed,
  copyState,
  onCopy,
  onSelect,
}: {
  variant: "preview" | "full";
  file: GeneratedFile;
  /** The paths of all files, one on each line. */
  paths: string;
  changed: ReadonlySet<number>;
  copyState: CopyState;
  onCopy: () => void;
  onSelect: (path: string) => void;
}) {
  const highlighter = useHighlighter();
  const lines = file.content.replace(/\n$/, "").split("\n").length;
  const bytes = new TextEncoder().encode(file.content).length;
  const stats = `${file.path} · ${lines} ${lines === 1 ? "line" : "lines"} · ${formatBytes(bytes)}`;
  const full = variant === "full";

  const copy = (
    <Button
      variant={copyState === "copied" ? "secondary" : "ghost"}
      size="sm"
      onClick={onCopy}
      aria-keyshortcuts="c"
      data-testid="copy-file"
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
      <span>
        {copyState === "copied" ? "Copied" : copyState === "failed" ? "Select and copy" : "Copy"}
      </span>
      <span className="sr-only"> {file.path}</span>
      <Kbd aria-hidden="true">C</Kbd>
    </Button>
  );

  return (
    <section
      aria-labelledby="code-title"
      data-testid={full ? "code-view" : "preview"}
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden",
        full && "motion-preset-fade rounded-xl border bg-card shadow-sm motion-duration-200",
      )}
    >
      <div className="flex min-h-12 items-center gap-2 border-b px-3 py-1.5">
        {full ? (
          <div className="flex min-w-0 flex-1 items-baseline gap-3 pl-1">
            <h2 id="code-title" className="truncate font-mono text-sm font-semibold">
              {file.path}
            </h2>
            <span className="truncate text-xs text-muted-foreground" data-testid="file-stats">
              {lines} {lines === 1 ? "line" : "lines"} · {formatBytes(bytes)}
            </span>
          </div>
        ) : (
          <>
            <h2 id="code-title" className="sr-only">
              Live preview
            </h2>
            <div className="min-w-0 flex-1">
              <FilePicker paths={paths} value={file.path} onChange={onSelect} />
            </div>
          </>
        )}
        {copy}
      </div>
      <div
        id={codeRegionId(file.path)}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A section would add a second landmark heading level here.
        role="region"
        aria-label={`Contents of ${file.path}`}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scroll region must take the focus, so that keyboard users can scroll it.
        tabIndex={0}
        data-testid="code-region"
        className="min-h-0 flex-1 overflow-auto bg-code outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <CodeView
          path={file.path}
          content={file.content}
          changed={changed}
          highlighter={highlighter}
          size={full ? "md" : "sm"}
        />
      </div>
      {(!full || copyState === "failed") && (
        <div className="flex min-h-9 items-center justify-between gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
          {!full && (
            <span className="truncate" data-testid="file-stats">
              {stats}
            </span>
          )}
          {copyState === "failed" && (
            <span role="alert" className="text-destructive">
              The clipboard is blocked. The text is selected: press Ctrl+C.
            </span>
          )}
        </div>
      )}
    </section>
  );
});
