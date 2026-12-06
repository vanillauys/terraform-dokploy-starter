import { createFileRoute, useRouter } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { AboutSection } from "@/components/about-section";
import { AppHeader } from "@/components/app-header";
import { ApplicationsSection } from "@/components/config-form/applications-section";
import { BackupsSection } from "@/components/config-form/backups-section";
import { ComposeSection } from "@/components/config-form/compose-section";
import { DatabasesSection } from "@/components/config-form/databases-section";
import type { Update } from "@/components/config-form/list";
import { NotificationsSection } from "@/components/config-form/notifications-section";
import { ProjectSection, uses } from "@/components/config-form/project-section";
import { ExportBar, type LinkState } from "@/components/export-bar";
import { PresetGallery } from "@/components/preset-gallery";
import { codeRegionId, type CopyState, PreviewPanel } from "@/components/preview/preview-panel";
import { SummaryStrip } from "@/components/preview/summary-strip";
import { SectionNav } from "@/components/section-nav";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AnnouncerProvider, useAnnounce } from "@/hooks/use-announcer";
import { ProviderSchemaProvider, useProviderSchema } from "@/hooks/use-provider-schema";
import { type Shortcut, useShortcuts } from "@/hooks/use-shortcuts";
import { type Config, DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import type { ProviderVersion } from "@/lib/provider-versions";
import { summarize } from "@/lib/summary";
import { decodeConfig, encodeConfig, SearchParams } from "@/lib/url-state";
import {
  clearDueEdit,
  followUrl,
  initialUrlSync,
  readDueEdit,
  saveDueEdit,
  wroteUrl,
} from "@/lib/url-sync";
import { cn } from "@/lib/utils";
import { zipFiles, zipName } from "@/lib/zip";

export const Route = createFileRoute("/")({
  validateSearch: SearchParams,
  component: ConfigurerPage,
});

const ShortcutHelp = lazy(() =>
  import("@/components/shortcut-help").then((m) => ({ default: m.ShortcutHelp })),
);

/** The text of a config without its provider version, to compare it with a preset. */
function keyOf(config: Config): string {
  return JSON.stringify({ ...config, version: undefined });
}

const PRESET_KEYS = PRESETS.map((p) => ({ id: p.id, key: keyOf(p.config) }));
const DEFAULT_KEY = keyOf(DEFAULT_CONFIG);

/** The wait after the last edit before the page writes the config to the URL. */
const URL_WRITE_DELAY = 250;

/**
 * The config lives in the URL. The page keeps a copy in state, so that a text field never waits
 * for the router. The page writes an edit to the URL after a short quiet time, and at once before
 * the page hides. A URL change that the page did not write (back, forward, a pasted link) wins.
 */
function useConfigState() {
  const { c } = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const [state, setState] = useState(() =>
    initialUrlSync(c ?? "", decodeConfig, readDueEdit(window.location.href)),
  );
  const followed = followUrl(state, c ?? "", decodeConfig);
  if (followed !== state) setState(followed);

  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  });

  const writeUrl = useCallback(
    (replace: boolean) => {
      const { config, synced } = latest.current;
      if (config === synced) return;
      const value = encodeConfig(config);
      latest.current = wroteUrl(latest.current, config, value ?? "");
      setState((s) => wroteUrl(s, config, value ?? ""));
      void navigate({
        search: value === undefined ? {} : { c: value },
        replace,
        resetScroll: false,
      });
      router.history.flush();
    },
    [navigate, router],
  );

  /** Writes a due edit to the URL at once. */
  const flushUrl = useCallback(() => writeUrl(true), [writeUrl]);

  useEffect(() => {
    if (state.config === state.synced) return;
    const timer = window.setTimeout(flushUrl, URL_WRITE_DELAY);
    return () => window.clearTimeout(timer);
  }, [state.config, state.synced, flushUrl]);

  useEffect(() => {
    clearDueEdit();
    // A reload reads the URL before the page hides, so the page also keeps a due edit for it.
    const onHide = () => {
      const { config, synced } = latest.current;
      if (config !== synced) saveDueEdit(window.location.href, encodeConfig(config) ?? "");
      flushUrl();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") onHide();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [flushUrl]);

  /** Changes the config. The URL follows after a short quiet time. */
  const update: Update = useCallback(
    (change) => setState((s) => ({ ...s, config: change(s.config) })),
    [],
  );

  /** Writes a config to the URL at once. A new history entry needs `replace: false`. */
  const commit = useCallback(
    (config: Config, replace: boolean) => {
      flushUrl();
      latest.current = { ...latest.current, config };
      setState((s) => ({ ...s, config }));
      writeUrl(replace);
    },
    [flushUrl, writeUrl],
  );

  const getConfig = useCallback(() => latest.current.config, []);

  return { config: state.config, update, commit, getConfig, flushUrl };
}

function ConfigurerPage() {
  return (
    <AnnouncerProvider>
      <Configurer />
    </AnnouncerProvider>
  );
}

const SchemaStatus = memo(function SchemaStatus() {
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
});

/** The switch between the form and the files on a small screen. */
const ViewToggle = memo(function ViewToggle({
  view,
  resources,
  onChange,
}: {
  view: "form" | "preview";
  resources: number;
  onChange: (view: "form" | "preview") => void;
}) {
  return (
    <ToggleGroup
      aria-label="Show"
      variant="segmented"
      spacing={0}
      value={[view]}
      onValueChange={(next) => {
        if (next[0] === "form" || next[0] === "preview") onChange(next[0]);
      }}
      className="w-full"
    >
      <ToggleGroupItem value="form" className="flex-1" data-testid="view-form">
        Configure
      </ToggleGroupItem>
      <ToggleGroupItem value="preview" className="flex-1" data-testid="view-preview">
        Files · {resources} resources
      </ToggleGroupItem>
    </ToggleGroup>
  );
});

function Configurer() {
  const { config, update, commit, getConfig, flushUrl } = useConfigState();
  const announce = useAnnounce();
  // The preview, the summary, and the preset match follow the deferred config, so that a key press
  // paints before the files build again.
  const deferred = useDeferredValue(config);
  const files = useMemo(() => generate(deferred), [deferred]);
  const summary = useMemo(() => summarize(files), [files]);
  const [activePath, setActivePath] = useState("project.tf");
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [view, setView] = useState<"form" | "preview">("form");
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpLoaded, setHelpLoaded] = useState(false);
  const [undo, setUndo] = useState<Config | undefined>(undefined);
  const [saved, setSaved] = useState<string | undefined>(undefined);
  const [linkState, setLinkState] = useState<LinkState>("idle");

  const active = files.find((f) => f.path === activePath) ?? files[0];
  const deferredKey = useMemo(() => keyOf(deferred), [deferred]);
  const activePreset = PRESET_KEYS.find((p) => p.key === deferredKey);

  const edit: Update = useCallback(
    (change) => {
      setUndo(undefined);
      update(change);
    },
    [update],
  );

  const selectPreset = useCallback(
    (id: string) => {
      const preset = PRESETS.find((p) => p.id === id);
      if (!preset) return;
      setUndo(undefined);
      commit({ ...preset.config, version: getConfig().version }, false);
      announce(`Loaded the preset ${preset.title}.`);
    },
    [commit, getConfig, announce],
  );

  const reset = () => {
    const current = getConfig();
    setUndo(current);
    commit({ ...DEFAULT_CONFIG, version: current.version }, false);
    announce("Reset to the default config. Select Undo to get your config back.");
  };

  const selectFile = useCallback((path: string) => {
    setActivePath(path);
    setCopyState("idle");
  }, []);

  const copy = useCallback(async () => {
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
  }, [active, announce]);

  const download = useCallback(() => {
    const current = getConfig();
    const name = zipName(current.project.name);
    const url = URL.createObjectURL(
      new Blob([zipFiles(generate(current))], { type: "application/zip" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(name);
    announce(`Saved ${name}. Unzip it, then run terraform init, plan, and apply.`);
  }, [getConfig, announce]);

  const copyLink = useCallback(async () => {
    flushUrl();
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkState("copied");
      announce("Copied the link to the clipboard. The link holds the full config.");
    } catch {
      setLinkState("failed");
      announce("The clipboard is blocked. Copy the link from the address bar.");
    }
    window.setTimeout(() => setLinkState((s) => (s === "copied" ? "idle" : s)), 2000);
  }, [flushUrl, announce]);

  const share = useCallback(async () => {
    flushUrl();
    try {
      await navigator.share({
        title: `${getConfig().project.name} on Dokploy`,
        url: window.location.href,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copyLink();
    }
  }, [flushUrl, getConfig, copyLink]);

  const onVersionChange = useCallback(
    (version: ProviderVersion) => edit((c) => ({ ...c, version })),
    [edit],
  );
  const showHelp = useCallback(() => {
    setHelpLoaded(true);
    setHelpOpen(true);
  }, []);
  const onCopy = useCallback(() => void copy(), [copy]);
  const onCopyLink = useCallback(() => void copyLink(), [copyLink]);
  const onShare = useCallback(() => void share(), [share]);
  const onDismiss = useCallback(() => setSaved(undefined), []);
  const header = useMemo(() => <SummaryStrip summary={summary} />, [summary]);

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
    { key: "l", label: "Copy the link to this config", run: onCopyLink },
    { key: "c", label: "Copy the current file", run: onCopy },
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
    { key: "?", label: "Show the keyboard shortcuts", run: showHelp },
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
          onVersionChange={onVersionChange}
          onShowShortcuts={showHelp}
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
                <SectionNav config={deferred} />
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
                        commit(undo, true);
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
                    disabled={deferredKey === DEFAULT_KEY}
                    data-testid="reset"
                  >
                    <RotateCcw aria-hidden="true" data-icon="inline-start" />
                    Reset
                  </Button>
                )}
              </div>
              <SchemaStatus />
              <ProjectSection
                project={config.project}
                githubSettings={config.github}
                gitlabSettings={config.gitlab}
                github={uses(config, "github")}
                gitlab={uses(config, "gitlab")}
                update={edit}
              />
              <ApplicationsSection
                items={config.applications}
                devExists={config.project.dev}
                update={edit}
              />
              <ComposeSection
                items={config.composes}
                devExists={config.project.dev}
                update={edit}
              />
              <DatabasesSection
                items={config.databases}
                devExists={config.project.dev}
                backupsEnabled={config.backups.enabled}
                update={edit}
              />
              <BackupsSection
                backups={config.backups}
                targets={config.databases.filter((d) => d.backup && d.engine !== "redis").length}
                update={edit}
              />
              <NotificationsSection items={config.notifications} update={edit} />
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
              onCopy={onCopy}
              header={header}
            />
          </div>
          <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur-sm lg:static lg:col-start-2 lg:border-0 lg:bg-transparent lg:px-0 lg:pt-0 lg:pb-6 lg:backdrop-blur-none">
            <ExportBar
              fileCount={files.length}
              saved={saved}
              linkState={linkState}
              canShare={"share" in navigator}
              onDownload={download}
              onCopyLink={onCopyLink}
              onShare={onShare}
              onDismiss={onDismiss}
            />
            <nav aria-label="View" className="lg:hidden">
              <ViewToggle view={view} resources={summary.resources} onChange={setView} />
            </nav>
          </div>
        </main>
        {helpLoaded && (
          <Suspense fallback={null}>
            <ShortcutHelp
              open={helpOpen}
              onOpenChange={setHelpOpen}
              shortcuts={shortcuts}
              extra={[{ keys: ["D"], label: "Switch the theme" }]}
            />
          </Suspense>
        )}
      </div>
      <AboutSection />
    </ProviderSchemaProvider>
  );
}
