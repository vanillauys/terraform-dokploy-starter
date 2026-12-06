import { Code2, Eye, FolderTree, LayoutGrid } from "lucide-react";
import { memo, type ReactNode, useLayoutEffect, useRef } from "react";

import { ShortcutsButton, ThemeToggle } from "@/components/app-header";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SIDE_WIDTH, type UiState } from "@/lib/ui-state";
import { cn } from "@/lib/utils";

/** The widest side column that the window allows now. */
function maxWidth(): number {
  return Math.max(SIDE_WIDTH.min, Math.min(SIDE_WIDTH.max, Math.round(window.innerWidth * 0.5)));
}

function clamp(width: number): number {
  return Math.round(Math.min(maxWidth(), Math.max(SIDE_WIDTH.min, width)));
}

/**
 * The drag handle on the left edge of the preview. Drag it with a pointer, or focus it and use
 * the arrow keys, Home, and End. The column writes the width to a CSS variable while the pointer
 * moves, and commits it at the end, so that a drag does not render the page on each move.
 */
function ResizeHandle({
  width,
  target,
  onCommit,
}: {
  width: number;
  target: React.RefObject<HTMLElement | null>;
  onCommit: (width: number) => void;
}) {
  const drag = useRef<{ x: number; width: number; live: number } | undefined>(undefined);
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- An hr cannot take the focus or the pointer events of a window splitter.
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the preview"
      aria-controls="side-column"
      aria-valuemin={SIDE_WIDTH.min}
      aria-valuemax={SIDE_WIDTH.max}
      aria-valuenow={width}
      aria-valuetext={`${width} pixels wide`}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A window splitter takes the focus (WAI-ARIA window splitter pattern).
      tabIndex={0}
      data-testid="side-resize"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, width, live: width };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        d.live = clamp(d.width + d.x - e.clientX);
        target.current?.style.setProperty("--side-width", `${d.live}px`);
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = undefined;
        if (d) onCommit(d.live);
      }}
      onPointerCancel={() => {
        drag.current = undefined;
        target.current?.style.setProperty("--side-width", `${width}px`);
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? SIDE_WIDTH.step * 4 : SIDE_WIDTH.step;
        const next =
          e.key === "ArrowLeft"
            ? width + step
            : e.key === "ArrowRight"
              ? width - step
              : e.key === "Home"
                ? SIDE_WIDTH.min
                : e.key === "End"
                  ? maxWidth()
                  : undefined;
        if (next === undefined) return;
        e.preventDefault();
        onCommit(clamp(next));
      }}
      className="group/resize absolute inset-y-0 -left-1.5 z-10 flex w-3 cursor-col-resize touch-none items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <span className="h-full w-px bg-border transition-colors group-hover/resize:w-0.5 group-hover/resize:bg-ring group-focus-visible/resize:w-0.5 group-focus-visible/resize:bg-ring group-active/resize:bg-primary" />
      <span className="absolute h-10 w-1.5 rounded-full border bg-card shadow-xs transition-colors group-hover/resize:border-ring group-focus-visible/resize:border-ring group-focus-visible/resize:ring-3 group-focus-visible/resize:ring-ring/50" />
    </div>
  );
}

/**
 * The side column: the menubar (theme, shortcuts, and the primary action), the two mode
 * switches, and the Files list or the live preview. In Code mode the main area shows the code,
 * so the column shows the Files list.
 */
export const SideColumn = memo(function SideColumn({
  ui,
  actions,
  notice,
  files,
  preview,
  summary,
  onShowShortcuts,
  onModeChange,
  onSideChange,
  onWidthChange,
}: {
  ui: Pick<UiState, "mode" | "side" | "width">;
  /** The primary actions at the end of the menubar. */
  actions: ReactNode;
  /** The confirmation after a download, or a clipboard note. */
  notice: ReactNode;
  files: ReactNode;
  preview: ReactNode;
  summary: ReactNode;
  onShowShortcuts: () => void;
  onModeChange: (mode: UiState["mode"]) => void;
  onSideChange: (side: UiState["side"]) => void;
  onWidthChange: (width: number) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const side = ui.mode === "code" ? "files" : ui.side;
  useLayoutEffect(() => {
    ref.current?.style.setProperty("--side-width", `${ui.width}px`);
  }, [ui.width]);

  return (
    <aside
      ref={ref}
      id="side-column"
      aria-label="Files and actions"
      data-side={side}
      className={cn(
        "relative flex min-h-0 shrink-0 flex-col border-l bg-sidebar",
        side === "preview" ? "w-side" : "w-90",
      )}
    >
      {side === "preview" && (
        <ResizeHandle width={ui.width} target={ref} onCommit={onWidthChange} />
      )}
      <div className="flex items-center gap-1.5 border-b px-3 py-2.5" data-testid="menubar">
        <ThemeToggle />
        <ShortcutsButton onClick={onShowShortcuts} />
        <div className="ml-auto flex items-center gap-2">{actions}</div>
      </div>
      {notice}
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <ToggleGroup
          aria-label="Main area"
          variant="segmented"
          size="sm"
          spacing={0}
          value={[ui.mode]}
          onValueChange={(next) => {
            if (next[0] === "ui" || next[0] === "code") onModeChange(next[0]);
          }}
          data-testid="mode-switch"
        >
          <ToggleGroupItem value="ui" title="Show the builder (U)" data-testid="mode-ui">
            <LayoutGrid aria-hidden="true" />
            UI
          </ToggleGroupItem>
          <ToggleGroupItem value="code" title="Show the code (U)" data-testid="mode-code">
            <Code2 aria-hidden="true" />
            Code
          </ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup
          aria-label="Side column"
          variant="segmented"
          size="sm"
          spacing={0}
          value={[side]}
          onValueChange={(next) => {
            if (next[0] === "files" || next[0] === "preview") onSideChange(next[0]);
          }}
          data-testid="side-switch"
        >
          <ToggleGroupItem value="files" title="Show the file list (V)" data-testid="side-files">
            <FolderTree aria-hidden="true" />
            Files
          </ToggleGroupItem>
          <ToggleGroupItem
            value="preview"
            title="Show the live preview (V)"
            data-testid="side-preview"
          >
            <Eye aria-hidden="true" />
            Preview
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {side === "preview" ? (
        <div
          key="preview"
          className="flex min-h-0 flex-1 motion-preset-fade flex-col motion-duration-200"
        >
          {preview}
        </div>
      ) : (
        <div
          key="files"
          className="min-h-0 flex-1 motion-preset-fade overflow-y-auto p-2 motion-duration-200"
        >
          {files}
        </div>
      )}
      {summary}
    </aside>
  );
});
