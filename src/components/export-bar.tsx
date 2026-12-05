import { Check, Download, Link, Share2, TriangleAlert, X } from "lucide-react";
import { memo } from "react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

export type LinkState = "idle" | "copied" | "failed";

const STEPS = ["terraform init", "terraform plan", "terraform apply"];
const DELAYS = ["motion-delay-150", "motion-delay-200", "motion-delay-300"];

/** The end of the task: get the files, or share the config. */
export const ExportBar = memo(function ExportBar({
  fileCount,
  saved,
  linkState,
  canShare,
  onDownload,
  onCopyLink,
  onShare,
  onDismiss,
}: {
  fileCount: number;
  saved: string | undefined;
  linkState: LinkState;
  canShare: boolean;
  onDownload: () => void;
  onCopyLink: () => void;
  onShare: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-col gap-3" data-testid="export-bar">
      {saved && (
        <section
          aria-labelledby="saved-title"
          className="motion-preset-slide-up-sm rounded-xl border bg-card p-4 shadow-sm motion-duration-300"
          data-testid="saved-panel"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 motion-preset-pop items-center justify-center rounded-full bg-success text-primary-foreground motion-delay-100">
                <Check aria-hidden="true" className="size-4" />
              </span>
              <div className="flex min-w-0 flex-col">
                <h2 id="saved-title" className="font-heading font-semibold font-semi-expanded">
                  Your files are ready
                </h2>
                <p className="truncate text-sm text-muted-foreground" data-testid="saved-name">
                  {saved}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onDismiss}
              aria-label="Close the next steps"
              data-testid="saved-close"
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <ol className="mt-4 flex flex-col gap-2 text-sm">
            <li className="flex gap-3">
              <span className="w-4 shrink-0 font-mono text-muted-foreground tabular-nums">1</span>
              <span>
                Unzip the files. Copy <code className="font-mono">terraform.tfvars.example</code> to{" "}
                <code className="font-mono">terraform.tfvars</code> and fill in the values.
              </span>
            </li>
            {STEPS.map((command, i) => (
              <li
                key={command}
                className={cn(
                  "flex motion-preset-slide-right-sm items-center gap-3 motion-duration-300",
                  DELAYS[i],
                )}
              >
                <span className="w-4 shrink-0 font-mono text-muted-foreground tabular-nums">
                  {i + 2}
                </span>
                <code className="rounded-md bg-code px-2 py-1 font-mono text-xs text-code-foreground">
                  {command}
                </code>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="flex items-center gap-2">
        <Button
          size="lg"
          onClick={onDownload}
          aria-keyshortcuts="s"
          className="flex-1 sm:flex-none"
          data-testid="download-zip"
        >
          <Download aria-hidden="true" data-icon="inline-start" />
          Download .zip
          <Kbd aria-hidden="true" className="max-sm:hidden">
            S
          </Kbd>
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={onCopyLink}
          aria-keyshortcuts="l"
          aria-label={linkState === "copied" ? "Link copied" : "Copy link"}
          data-testid="copy-link"
        >
          {linkState === "copied" ? (
            <Check
              aria-hidden="true"
              data-icon="inline-start"
              className="motion-preset-pop text-success"
            />
          ) : linkState === "failed" ? (
            <TriangleAlert aria-hidden="true" data-icon="inline-start" />
          ) : (
            <Link aria-hidden="true" data-icon="inline-start" />
          )}
          <span aria-hidden="true">{linkState === "copied" ? "Link copied" : "Copy link"}</span>
          <Kbd aria-hidden="true" className="max-sm:hidden">
            L
          </Kbd>
        </Button>
        {canShare && (
          <Button
            size="icon-lg"
            variant="outline"
            onClick={onShare}
            aria-label="Share the link"
            className="lg:hidden"
            data-testid="share-link"
          >
            <Share2 aria-hidden="true" />
          </Button>
        )}
        <span className="ml-auto text-sm text-muted-foreground tabular-nums max-sm:hidden">
          {fileCount} files
        </span>
      </div>
      {linkState === "failed" && (
        <p role="alert" className="text-sm text-muted-foreground" data-testid="copy-link-failed">
          The clipboard is blocked. Copy the link from the address bar.
        </p>
      )}
    </div>
  );
});
