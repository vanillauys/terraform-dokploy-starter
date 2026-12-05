import { createFileRoute } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";

import { AboutSection } from "@/components/about-section";
import { AppHeader } from "@/components/app-header";
import { ApplicationsSection } from "@/components/config-form/applications-section";
import { BackupsSection } from "@/components/config-form/backups-section";
import { ComposeSection } from "@/components/config-form/compose-section";
import { DatabasesSection } from "@/components/config-form/databases-section";
import type { Update } from "@/components/config-form/list";
import { NotificationsSection } from "@/components/config-form/notifications-section";
import { ProjectSection } from "@/components/config-form/project-section";
import { ExportBar, type LinkState } from "@/components/export-bar";
import { PresetGallery } from "@/components/preset-gallery";
import { codeRegionId, type CopyState, PreviewPanel } from "@/components/preview/preview-panel";
import { SummaryStrip } from "@/components/preview/summary-strip";
import { SectionNav } from "@/components/section-nav";
import { helpRows, ShortcutHelp } from "@/components/shortcut-help";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AnnouncerProvider, useAnnounce } from "@/hooks/use-announcer";
import { ProviderSchemaProvider, useProviderSchema } from "@/hooks/use-provider-schema";
import { type Shortcut, useShortcuts } from "@/hooks/use-shortcuts";
import { type Config, DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { summarize } from "@/lib/summary";
import { decodeConfig, encodeConfig, SearchParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { zipFiles, zipName } from "@/lib/zip";

export const Route = createFileRoute("/")({
  validateSearch: SearchParams,
  component: ConfigurerPage,
});

function same(a: Config, b: Config): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The config lives in the URL. The page keeps a copy in state, so that a text field never waits
 * for the router. A URL change that the page did not write (back, forward, a pasted link) wins.
 */
function useConfigState() {
  const { c } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [state, setState] = useState(() => ({
    config: decodeConfig(c),
    seen: c ?? "",
    pending: [] as string[],
  }));

  const urlValue = c ?? "";
  if (urlValue !== state.seen) {
    const index = state.pending.indexOf(urlValue);
    setState(
      index === -1
        ? { config: decodeConfig(c), seen: urlValue, pending: [] }
        : { ...state, seen: urlValue, pending: state.pending.slice(index + 1) },
    );
  }

  const write = (config: Config, replace: boolean) => {
    const next = encodeConfig(config);
    setState((s) => ({ ...s, config, pending: [...s.pending, next ?? ""] }));
    void navigate({
      search: next === undefined ? {} : { c: next },
      replace,
      resetScroll: false,
    });
  };

  return { config: state.config, write };
}

function ConfigurerPage() {
  return (
    <AnnouncerProvider>
      <Configurer />
    </AnnouncerProvider>
  );
}

function SchemaStatus() {
  const state = useProviderSchema();
  if (state.status !== "error") return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"
      data-testid="schema-error"
    >
      <span>The field help did not load. The form and the files still work.</span>
      <Button variant="outline" size="sm" onClick={state.retry} data-testid="schema-retry">
        Try again
      </Button>
    </div>
  );
}

function Configurer() {
  const { config, write } = useConfigState();
  const announce = useAnnounce();
  const files = useMemo(() => generate(config), [config]);
  const summary = useMemo(() => summarize(files), [files]);
  const [activePath, setActivePath] = useState("main.tf");
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [view, setView] = useState<"form" | "preview">("form");
  const [helpOpen, setHelpOpen] = useState(false);
  const [undo, setUndo] = useState<Config | undefined>(undefined);
  const [saved, setSaved] = useState<string | undefined>(undefined);
  const [linkState, setLinkState] = useState<LinkState>("idle");

  const active = files.find((f) => f.path === activePath) ?? files[0];
  const activePreset = PRESETS.find((p) => same({ ...p.config, version: config.version }, config));

  const update: Update = (change) => {
    setUndo(undefined);
    write(change(config), true);
  };

  const selectPreset = (id: string) => {
    const preset = PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setUndo(undefined);
    write({ ...preset.config, version: config.version }, false);
    announce(`Loaded the preset ${preset.title}.`);
  };

  const reset = () => {
    setUndo(config);
    write({ ...DEFAULT_CONFIG, version: config.version }, false);
    announce("Reset to the default config. Select Undo to get your config back.");
  };

  const selectFile = (path: string) => {
    setActivePath(path);
    setCopyState("idle");
  };

  const copy = async () => {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(active.content);
      setCopyState("copied");
      announce(`Copied ${active.path} to the clipboard.`);
    } catch {
      const region = document.getElementById(codeRegionId(active.path));
      const selection = window.getSelection();
      if (region && selection) {
        const range = document.createRange();
        range.selectNodeContents(region);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      setCopyState("failed");
      announce("The clipboard is blocked. The text is selected. Press Control C to copy it.");
    }
    window.setTimeout(() => setCopyState((s) => (s === "copied" ? "idle" : s)), 2000);
  };

  const download = () => {
    const name = zipName(config.project.name);
    const url = URL.createObjectURL(new Blob([zipFiles(files)], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(name);
    announce(`Saved ${name}. Unzip it, then run terraform init, plan, and apply.`);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkState("copied");
      announce("Copied the link to the clipboard. The link holds the full config.");
    } catch {
      setLinkState("failed");
      announce("The clipboard is blocked. Copy the link from the address bar.");
    }
    window.setTimeout(() => setLinkState((s) => (s === "copied" ? "idle" : s)), 2000);
  };

  const share = async () => {
    try {
      await navigator.share({
        title: `${config.project.name} on Dokploy`,
        url: window.location.href,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copyLink();
    }
  };

  const step = (by: number) => {
    const i = files.findIndex((f) => f.path === active?.path);
    const next = files[(i + by + files.length) % files.length];
    if (next) {
      selectFile(next.path);
      announce(`Showing ${next.path}.`);
    }
  };

  const showFiles = () => {
    setView("preview");
    requestAnimationFrame(
      () => active && document.getElementById(codeRegionId(active.path))?.focus(),
    );
  };

  const shortcuts: Shortcut[] = [
    { key: "s", label: "Download the files as a .zip", run: download },
    { key: "l", label: "Copy the link to this config", run: () => void copyLink() },
    { key: "c", label: "Copy the current file", run: () => void copy() },
    { key: "]", label: "Show the next file", run: () => step(1) },
    { key: "[", label: "Show the previous file", run: () => step(-1) },
    ...files.slice(0, 9).map((f, i) => ({
      key: String(i + 1),
      label: "Show file 1 to 9",
      run: () => selectFile(f.path),
    })),
    {
      key: "p",
      label: "Go to the presets",
      run: () => {
        setView("form");
        requestAnimationFrame(() =>
          document.getElementById(`preset-${activePreset?.id ?? PRESETS[0]?.id ?? ""}`)?.focus(),
        );
      },
    },
    {
      key: "e",
      label: "Go to the form",
      run: () => {
        setView("form");
        requestAnimationFrame(() => document.getElementById("project-name")?.focus());
      },
    },
    { key: "f", label: "Go to the file contents", run: showFiles },
    { key: "?", label: "Show the keyboard shortcuts", run: () => setHelpOpen(true) },
  ];
  useShortcuts(shortcuts);

  if (!active) return null;

  return (
    <ProviderSchemaProvider version={config.version}>
      <div className="relative flex min-h-svh flex-col lg:h-dvh lg:overflow-hidden">
        <a
          href="#configure"
          className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to the form
        </a>
        <AppHeader
          version={config.version}
          onVersionChange={(version) => update((c) => ({ ...c, version }))}
          onShowShortcuts={() => setHelpOpen(true)}
        />
        <main className="mx-auto grid w-full max-w-screen-2xl flex-1 gap-6 lg:min-h-0 lg:grid-cols-2 lg:grid-rows-main lg:gap-x-8 lg:gap-y-3 lg:px-6">
          <div
            id="configure"
            tabIndex={-1}
            className={cn(
              "relative flex min-w-0 flex-col gap-10 px-4 pt-6 pb-40 outline-none sm:px-6 lg:row-span-2 lg:overflow-y-auto lg:px-1 lg:pb-12",
              view === "preview" && "max-lg:hidden",
            )}
          >
            <PresetGallery activeId={activePreset?.id} onSelect={selectPreset} />
            <div className="flex flex-col gap-10">
              <div className="sticky top-0 z-10 -mx-1 flex items-center justify-between gap-2 border-b bg-background/90 px-1 py-2 backdrop-blur-sm lg:-top-6">
                <SectionNav config={config} />
                {undo ? (
                  <div
                    className="flex shrink-0 motion-preset-fade items-center gap-2 text-sm"
                    data-testid="undo-bar"
                  >
                    <span className="text-muted-foreground">Config reset.</span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        write(undo, true);
                        setUndo(undefined);
                        announce("Restored your config.");
                      }}
                      data-testid="undo-reset"
                    >
                      Undo
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={reset}
                    disabled={same(config, { ...DEFAULT_CONFIG, version: config.version })}
                    data-testid="reset"
                  >
                    <RotateCcw aria-hidden="true" data-icon="inline-start" />
                    Reset
                  </Button>
                )}
              </div>
              <SchemaStatus />
              <ProjectSection config={config} update={update} />
              <ApplicationsSection config={config} update={update} />
              <ComposeSection config={config} update={update} />
              <DatabasesSection config={config} update={update} />
              <BackupsSection config={config} update={update} />
              <NotificationsSection config={config} update={update} />
            </div>
          </div>
          <div
            id="files"
            className={cn(
              "min-w-0 px-4 pt-6 pb-40 sm:px-6 lg:min-h-0 lg:px-0 lg:pb-0",
              view === "form" && "max-lg:hidden",
            )}
          >
            <PreviewPanel
              files={files}
              active={active}
              onActiveChange={selectFile}
              copyState={copyState}
              onCopy={() => void copy()}
              header={<SummaryStrip summary={summary} />}
            />
          </div>
          <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur-sm lg:static lg:col-start-2 lg:border-0 lg:bg-transparent lg:px-0 lg:pt-0 lg:pb-6 lg:backdrop-blur-none">
            <ExportBar
              fileCount={files.length}
              saved={saved}
              linkState={linkState}
              canShare={"share" in navigator}
              onDownload={download}
              onCopyLink={() => void copyLink()}
              onShare={() => void share()}
              onDismiss={() => setSaved(undefined)}
            />
            <nav aria-label="View" className="lg:hidden">
              <ToggleGroup
                aria-label="Show"
                variant="segmented"
                spacing={0}
                value={[view]}
                onValueChange={(next) => {
                  if (next[0] === "form" || next[0] === "preview") setView(next[0]);
                }}
                className="w-full"
              >
                <ToggleGroupItem value="form" className="flex-1" data-testid="view-form">
                  Configure
                </ToggleGroupItem>
                <ToggleGroupItem value="preview" className="flex-1" data-testid="view-preview">
                  Files · {summary.resources} resources
                </ToggleGroupItem>
              </ToggleGroup>
            </nav>
          </div>
        </main>
        <ShortcutHelp
          open={helpOpen}
          onOpenChange={setHelpOpen}
          shortcuts={helpRows(shortcuts, [{ keys: ["D"], label: "Switch the theme" }])}
        />
      </div>
      <AboutSection />
    </ProviderSchemaProvider>
  );
}
