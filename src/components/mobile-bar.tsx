import { ArrowLeft, FolderTree, X } from "lucide-react";
import { memo, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";

export type SheetView = "closed" | "list" | "code";

/**
 * The side column of a small screen: a bottom bar with the primary actions and the Files button.
 * The Files button opens a sheet with the file list. A file in the list opens its code there.
 */
export const MobileBar = memo(function MobileBar({
  fileCount,
  actions,
  notice,
  sheet,
  onSheetChange,
  list,
  code,
  summary,
}: {
  fileCount: number;
  actions: ReactNode;
  notice: ReactNode;
  sheet: SheetView;
  onSheetChange: (view: SheetView) => void;
  list: ReactNode;
  code: ReactNode;
  summary: ReactNode;
}) {
  return (
    <>
      <div
        className="@container/bar fixed inset-x-0 bottom-0 z-30 flex flex-col gap-3 border-t bg-background/95 px-3 py-3 backdrop-blur-sm"
        data-testid="export-bar"
      >
        {notice}
        <nav aria-label="Files and actions" className="flex items-center gap-2">
          <Button
            size="touch"
            variant="secondary"
            shape="pill"
            onClick={() => onSheetChange("list")}
            aria-haspopup="dialog"
            data-testid="open-files"
          >
            <FolderTree aria-hidden="true" />
            <span className="sr-only">
              Files, {fileCount} {fileCount === 1 ? "file" : "files"}
            </span>
            <span aria-hidden="true" className="@max-xs/bar:hidden">
              Files
            </span>
            <span
              aria-hidden="true"
              className="rounded-full bg-background px-1.5 font-mono text-xs tabular-nums @max-xs/bar:hidden"
            >
              {fileCount}
            </span>
          </Button>
          {actions}
        </nav>
      </div>
      <Sheet open={sheet !== "closed"} onOpenChange={(open) => !open && onSheetChange("closed")}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="h-full"
          data-testid="files-sheet"
        >
          <div className="flex items-center gap-2 border-b px-2 py-1.5">
            {sheet === "code" ? (
              <Button
                variant="ghost"
                size="touch"
                onClick={() => onSheetChange("list")}
                data-testid="sheet-back"
              >
                <ArrowLeft aria-hidden="true" data-icon="inline-start" />
                All files
              </Button>
            ) : (
              <SheetTitle className="ml-2 flex-1">Your Terraform files</SheetTitle>
            )}
            {sheet === "code" && <SheetTitle className="sr-only">Your Terraform files</SheetTitle>}
            <SheetDescription className="sr-only">
              The files that the builder makes. Select a file to read its code.
            </SheetDescription>
            <Button
              variant="ghost"
              size="icon-touch"
              className="ml-auto"
              aria-label="Close the files"
              onClick={() => onSheetChange("closed")}
              data-testid="sheet-close"
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          {sheet === "code" ? (
            <div className="flex min-h-0 flex-1 flex-col">{code}</div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto p-2">{list}</div>
              {summary}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
});
