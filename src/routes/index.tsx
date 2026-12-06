import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ChevronDown, LayoutTemplate, RotateCcw } from "lucide-react";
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
import { AppHeader, ThemeToggle } from "@/components/app-header";
import { BuilderChain, DomainTiles } from "@/components/builder/domain-tiles";
import { Welcome } from "@/components/builder/welcome";
import { BackupsSection } from "@/components/config-form/backups-section";
import { DatabasesSection } from "@/components/config-form/databases-section";
import { focusLater } from "@/components/config-form/form-section";
import type { Update } from "@/components/config-form/list";
import { NotificationsSection } from "@/components/config-form/notifications-section";
import { ProjectSection, uses } from "@/components/config-form/project-section";
import { ServicesSection } from "@/components/config-form/services-section";
import { ExportActions, LinkFailedNote, type LinkState, SavedPanel } from "@/components/export-bar";
import { MobileBar, type SheetView } from "@/components/mobile-bar";
import { CodePane, codeRegionId, type CopyState } from "@/components/preview/code-pane";
import { type FileEntry, FileList } from "@/components/preview/file-list";
import { FilesPending, PreviewPending } from "@/components/preview/schema-pending";
import { SummaryStrip } from "@/components/preview/summary-strip";
import { buildCandidates, type ResourceEnv, ResourceEnvContext } from "@/components/resources/env";
import { ResourcesSkeleton } from "@/components/resources/form-skeleton";
import { SideColumn } from "@/components/side-column";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { AnnouncerProvider, useAnnounce } from "@/hooks/use-announcer";
import { useFileChanges } from "@/hooks/use-file-changes";
import { useMediaQuery } from "@/hooks/use-media-query";
import { publishProblems } from "@/hooks/use-problems";
import {
  loadSchema,
  ProviderSchemaProvider,
  type SchemaState,
  useSchemaLoader,
} from "@/hooks/use-provider-schema";
import { type Shortcut, useShortcuts } from "@/hooks/use-shortcuts";
import { type Config, DEFAULT_CONFIG } from "@/lib/config";
import { DOMAIN, DOMAIN_IDS, DOMAINS, type DomainId, domainStatus } from "@/lib/domains";
import { generate, type Problem } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import type { ProviderVersion } from "@/lib/provider-versions";
import type { ExtraResource } from "@/lib/resources/model";
import { hasExtras, isMissingRequired } from "@/lib/resources/render";
import { summarize } from "@/lib/summary";
import { readUiState, type UiState, writeUiState } from "@/lib/ui-state";
import { decodeConfig, encodeConfig, SearchParams } from "@/lib/url-state";
import {
  clearDueEdit,
  followUrl,
  initialUrlSync,
  readDueEdit,
  saveDueEdit,
  wroteUrl,
} from "@/lib/url-sync";
import { zipFiles, zipName } from "@/lib/zip";

export const Route = createFileRoute("/")({
  validateSearch: SearchParams,
  component: ConfigurerPage,
});

const ShortcutHelp = lazy(() =>
  import("@/components/shortcut-help").then((m) => ({ default: m.ShortcutHelp })),
);
const ResourcesSection = lazy(() =>
  import("@/components/resources/resources-section").then((m) => ({
    default: m.ResourcesSection,
  })),
);
const PresetDialog = lazy(() =>
  import("@/components/preset-dialog").then((m) => ({ default: m.PresetDialog })),
);

/** The text of a config without its provider version, to compare it with a preset. */
function keyOf(config: Config): string {
  return JSON.stringify({ ...config, version: undefined });
}

const PRESET_KEYS = PRESETS.map((p) => ({ id: p.id, key: keyOf(p.config) }));
const DEFAULT_KEY = keyOf(DEFAULT_CONFIG);

/** The wait after the last edit before the page writes the config to the URL. */
const URL_WRITE_DELAY = 250;

/** The time that a "Copied" state shows. */
const COPIED_TIME = 2000;

/** The width from which the page shows the side column. Below it, a bottom bar. */
const DESKTOP = "(min-width: 64rem)";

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

const SchemaStatus = memo(function SchemaStatus({ state }: { state: SchemaState }) {
  if (state.status !== "error") return null;
  return (
    <div
      role="alert"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"
      data-testid="schema-error"
    >
      <span>
        The provider schema did not load. The field help and the extra resources need it. The preset
        parts and their files still work.
      </span>
      <Button variant="outline" size="sm" onClick={state.retry} data-testid="schema-retry">
        Try again
      </Button>
    </div>
  );
});

/** Opens the preset dialog. It shows which preset is active, or "Custom config". */
const PresetButton = memo(function PresetButton({
  title,
  onOpen,
}: {
  title: string | undefined;
  onOpen: () => void;
}) {
  const status = title === undefined ? "Custom config" : `Preset: ${title}`;
  return (
    <Button
      variant="outline"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-keyshortcuts="p"
      aria-label={`Start from a preset. ${status}`}
      title="Start from a preset (P)"
      data-testid="preset-open"
    >
      <LayoutTemplate aria-hidden="true" data-icon="inline-start" />
      <span
        data-testid="preset-status"
        aria-live="polite"
        className="max-w-52 truncate sm:max-w-none"
      >
        {status}
      </span>
      <ChevronDown aria-hidden="true" data-icon="inline-end" />
    </Button>
  );
});

function lineCount(content: string): number {
  return content.replace(/\n$/, "").split("\n").length;
}

const NO_LINES: ReadonlySet<number> = new Set();

const PRESET_DOMAINS: Record<string, DomainId> = {
  project: "project",
  environment: "project",
  application: "services",
  applicationDomain: "services",
  compose: "services",
  composeDomain: "services",
  database: "databases",
  destination: "backups",
  backup: "backups",
  notification: "notifications",
};

/** The parts with an error in their extra resources or extra attributes, for the tile marks. */
function problemDomains(problems: readonly Problem[]): ReadonlySet<DomainId> {
  const out = new Set<DomainId>();
  for (const p of problems) {
    if (p.severity !== "error" || isMissingRequired(p)) continue;
    if (p.owner.kind === "resource") out.add("resources");
    if (p.owner.kind === "preset") {
      const domain = PRESET_DOMAINS[p.owner.object.kind];
      if (domain !== undefined) out.add(domain);
    }
  }
  return out;
}

function isDomain(value: unknown): value is DomainId {
  return DOMAIN_IDS.some((d) => d === value);
}

function Configurer() {
  const { config, update, commit, getConfig, flushUrl } = useConfigState();
  const announce = useAnnounce();
  const desktop = useMediaQuery(DESKTOP);
  // The files, the summary, the tiles, and the preset match follow the deferred config, so that a
  // key press paints before the files build again.
  const deferred = useDeferredValue(config);
  const schemaState = useSchemaLoader(config.version);
  const schema = schemaState.status === "ready" ? schemaState.schema : undefined;
  // One generator run gives the files, the problems of the extras, and the reference targets.
  const built = useMemo(() => {
    const problems: Problem[] = [];
    const targets = new Map<string, string>();
    const files = generate(deferred, { schema, problems, targets });
    return { files, problems, targets };
  }, [deferred, schema]);
  const files = built.files;
  // Without the schema the files leave out the extras, so the page waits instead of a wrong flash.
  const pending = schemaState.status === "loading" && hasExtras(deferred);
  const summary = useMemo(() => summarize(files), [files]);
  const changes = useFileChanges(files, pending);
  const status = useMemo(() => domainStatus(deferred), [deferred]);
  useEffect(() => publishProblems(built.problems), [built.problems]);
  const marked = useMemo(() => problemDomains(built.problems), [built.problems]);
  const candidates = useMemo(
    () => buildCandidates(deferred, built.targets),
    [deferred, built.targets],
  );

  const [ui, setUi] = useState<UiState>(() => readUiState());
  const [visited, setVisited] = useState<ReadonlySet<DomainId>>(() => new Set([ui.domain]));
  const [copy, setCopy] = useState<{ path: string; state: CopyState }>({
    path: "",
    state: "idle",
  });
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpLoaded, setHelpLoaded] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [presetsLoaded, setPresetsLoaded] = useState(false);
  const [sheet, setSheet] = useState<SheetView>("closed");
  const [undo, setUndo] = useState<Config | undefined>(undefined);
  const [pickerRequest, setPickerRequest] = useState(0);
  const [saved, setSaved] = useState<string | undefined>(undefined);
  const [linkState, setLinkState] = useState<LinkState>("idle");
  const copyTimer = useRef<number | undefined>(undefined);
  const linkTimer = useRef<number | undefined>(undefined);

  useEffect(() => writeUiState(ui), [ui]);
  useEffect(
    () => () => {
      window.clearTimeout(copyTimer.current);
      window.clearTimeout(linkTimer.current);
    },
    [],
  );

  // The file follows the open part, until the user picks a file by hand.
  const domainFile = DOMAIN[ui.domain].file;
  const shownPath = !ui.pinned && files.some((f) => f.path === domainFile) ? domainFile : ui.file;
  const active = files.find((f) => f.path === shownPath) ?? files[0];
  const copyState = copy.path === active?.path ? copy.state : "idle";
  const paths = files.map((f) => f.path).join("\n");
  const entries = useMemo<FileEntry[]>(
    () =>
      files.map((f) => ({
        path: f.path,
        lines: lineCount(f.content),
        changed: changes.paths.has(f.path),
      })),
    [files, changes],
  );

  const deferredKey = useMemo(() => keyOf(deferred), [deferred]);
  const activePreset = PRESET_KEYS.find((p) => p.key === deferredKey);
  const activeTitle = PRESETS.find((p) => p.id === activePreset?.id)?.title;
  const starter =
    deferred.applications.length === 0 &&
    deferred.composes.length === 0 &&
    deferred.databases.length === 0 &&
    deferred.notifications.length === 0 &&
    !deferred.backups.enabled &&
    deferred.resources.length === 0;

  const edit: Update = useCallback(
    (change) => {
      setUndo(undefined);
      update(change);
    },
    [update],
  );

  const addLinked = useCallback(
    (resource: ExtraResource) => {
      edit((c) =>
        c.resources.some((r) => r.key === resource.key)
          ? c
          : { ...c, resources: [...c.resources, resource] },
      );
      announce(`Added the resource ${resource.name} and linked it.`);
    },
    [edit, announce],
  );
  const env = useMemo<ResourceEnv>(
    () => ({ candidates, getConfig, add: addLinked }),
    [candidates, getConfig, addLinked],
  );

  const openDomain = useCallback(
    (id: DomainId) => {
      setUi((u) => ({ ...u, domain: id, mode: "ui", file: shownPath, pinned: false }));
      setVisited((v) => (v.has(id) ? v : new Set([...v, id])));
    },
    [shownPath],
  );

  /** Picks a file by hand. The file stays until the user opens another part. */
  const pickFile = useCallback((path: string) => {
    setUi((u) => ({ ...u, file: path, pinned: true }));
  }, []);

  /** Opens a file from the file list: the main area shows its code. */
  const openFile = useCallback(
    (path: string) => {
      setUi((u) => ({ ...u, file: path, pinned: true, mode: "code" }));
      if (!desktop) setSheet("code");
    },
    [desktop],
  );

  const setMode = useCallback((mode: UiState["mode"]) => setUi((u) => ({ ...u, mode })), []);
  const setSide = useCallback(
    (side: UiState["side"]) =>
      setUi((u) => ({ ...u, side, mode: side === "preview" ? "ui" : u.mode })),
    [],
  );
  const setWidth = useCallback((width: number) => setUi((u) => ({ ...u, width })), []);

  const openPresets = useCallback(() => {
    setPresetsLoaded(true);
    setPresetsOpen(true);
  }, []);

  const selectPreset = useCallback(
    (id: string) => {
      const preset = PRESETS.find((p) => p.id === id);
      if (!preset) return;
      setUndo(undefined);
      setPresetsOpen(false);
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

  const copyFile = useCallback(async () => {
    if (!active) return;
    window.clearTimeout(copyTimer.current);
    try {
      await navigator.clipboard.writeText(active.content);
      setCopy({ path: active.path, state: "copied" });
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
      setCopy({ path: active.path, state: "failed" });
      announce("The clipboard is blocked. The text is selected. Press Control C to copy it.");
    }
    copyTimer.current = window.setTimeout(
      () => setCopy((c) => (c.state === "copied" ? { ...c, state: "idle" } : c)),
      COPIED_TIME,
    );
  }, [active, announce]);

  const download = useCallback(async () => {
    const current = getConfig();
    // The extras need the schema. A download during the load waits for it.
    const loaded = hasExtras(current)
      ? await loadSchema(current.version).catch(() => undefined)
      : undefined;
    const name = zipName(current.project.name);
    const url = URL.createObjectURL(
      new Blob([zipFiles(generate(current, { schema: loaded }))], { type: "application/zip" }),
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
    window.clearTimeout(linkTimer.current);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkState("copied");
      announce("Copied the link to the clipboard. The link holds the full config.");
    } catch {
      setLinkState("failed");
      announce("The clipboard is blocked. Copy the link from the address bar.");
    }
    linkTimer.current = window.setTimeout(
      () => setLinkState((s) => (s === "copied" ? "idle" : s)),
      COPIED_TIME,
    );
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
  const onCopy = useCallback(() => void copyFile(), [copyFile]);
  const onDownload = useCallback(() => void download(), [download]);
  const onCopyLink = useCallback(() => void copyLink(), [copyLink]);
  const onShare = useCallback(() => void share(), [share]);
  const onDismiss = useCallback(() => setSaved(undefined), []);
  const onTabChange = useCallback(
    (value: unknown) => {
      if (isDomain(value)) openDomain(value);
    },
    [openDomain],
  );
  const openPicker = useCallback(() => {
    openDomain("resources");
    setPickerRequest((n) => n + 1);
  }, [openDomain]);
  const onWelcomeAdd = useCallback(
    (id: DomainId) => {
      if (id === "resources") {
        openPicker();
        return;
      }
      openDomain(id);
      focusLater(
        id === "services"
          ? "applications-add-github"
          : id === "databases"
            ? "databases-add-postgres"
            : "notifications-add-discord",
      );
    },
    [openDomain, openPicker],
  );

  /** True when the page shows the code of the active file now. */
  const codeShown = desktop ? ui.mode === "code" || ui.side === "preview" : sheet === "code";

  const showCode = () => {
    if (!desktop) setSheet("code");
    else if (!codeShown) setMode("code");
  };

  const step = (by: number) => {
    const i = files.findIndex((f) => f.path === active?.path);
    const next = files[(i + by + files.length) % files.length];
    if (!next) return;
    pickFile(next.path);
    showCode();
    announce(`Showing ${next.path}.`);
  };

  const stepDomain = (by: number) => {
    const i = DOMAIN_IDS.indexOf(ui.domain);
    const next = DOMAIN_IDS[(i + by + DOMAIN_IDS.length) % DOMAIN_IDS.length];
    if (!next) return;
    openDomain(next);
    announce(`Opened ${DOMAIN[next].label}.`);
  };

  const shortcuts: Shortcut[] = [
    { key: "s", label: "Download the files as a .zip", run: onDownload },
    { key: "l", label: "Copy the link to this config", run: onCopyLink },
    { key: "c", label: "Copy the current file", run: onCopy },
    { key: "]", label: "Show the next file", run: () => step(1) },
    { key: "[", label: "Show the previous file", run: () => step(-1) },
    ...files.slice(0, 9).map((f, i) => ({
      key: String(i + 1),
      label: "Show the file with that number",
      run: () => {
        pickFile(f.path);
        showCode();
      },
    })),
    { key: "j", label: "Open the next part", run: () => stepDomain(1) },
    { key: "k", label: "Open the previous part", run: () => stepDomain(-1) },
    {
      key: "u",
      label: "Switch the main area between UI and Code",
      run: () => {
        const mode = ui.mode === "ui" ? "code" : "ui";
        setMode(mode);
        announce(mode === "ui" ? "Showing the builder." : `Showing the code of ${shownPath}.`);
      },
    },
    {
      key: "v",
      label: "Switch the side column between Files and Preview",
      run: () => {
        const side = ui.mode === "code" || ui.side === "files" ? "preview" : "files";
        setSide(side);
        announce(side === "files" ? "Showing the file list." : "Showing the live preview.");
      },
    },
    { key: "p", label: "Start from a preset", run: openPresets },
    { key: "r", label: "Add a resource", run: openPicker },
    {
      key: "e",
      label: "Go to the open part",
      run: () => {
        setMode("ui");
        requestAnimationFrame(() => {
          const panel = `#configure [aria-labelledby='domain-tab-${ui.domain}']`;
          const first = (selector: string) =>
            [...document.querySelectorAll<HTMLElement>(`${panel} ${selector}`)].find((el) =>
              el.checkVisibility(),
            );
          (first(":is(input, textarea)") ?? first("button"))?.focus();
        });
      },
    },
    {
      key: "f",
      label: "Go to the file contents",
      run: () => {
        showCode();
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>("[data-testid='code-region']")?.focus(),
        );
      },
    },
    { key: "?", label: "Show the keyboard shortcuts", run: showHelp },
  ];
  useShortcuts(shortcuts);

  if (!active) return null;

  const actions = (
    <ExportActions
      variant={desktop ? "menubar" : "bar"}
      linkState={linkState}
      canShare={"share" in navigator}
      onDownload={onDownload}
      onCopyLink={onCopyLink}
      onShare={onShare}
    />
  );
  const notice =
    saved || linkState === "failed" ? (
      <div className="flex flex-col gap-2 lg:border-b lg:p-3">
        {linkState === "failed" && <LinkFailedNote />}
        {saved && <SavedPanel saved={saved} onDismiss={onDismiss} />}
      </div>
    ) : undefined;
  const fileList = pending ? (
    <FilesPending count={files.length + 1} touch={!desktop} />
  ) : (
    <FileList entries={entries} active={active.path} onOpen={openFile} touch={!desktop} />
  );
  const pane = (variant: "preview" | "full") =>
    pending ? (
      <PreviewPending />
    ) : (
      <CodePane
        variant={variant}
        file={active}
        paths={paths}
        changed={changes.lines.get(active.path) ?? NO_LINES}
        copyState={copyState}
        onCopy={onCopy}
        onSelect={pickFile}
      />
    );
  const summaryStrip = <SummaryStrip summary={summary} pending={pending} />;
  const codeMode = desktop && ui.mode === "code";

  return (
    <ProviderSchemaProvider state={schemaState}>
      <ResourceEnvContext.Provider value={env}>
        <div className="relative flex min-h-svh flex-col lg:h-dvh lg:min-h-0">
          <a
            href="#builder"
            className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            Skip to the builder
          </a>
          <AppHeader version={config.version} onVersionChange={onVersionChange}>
            {!desktop && <ThemeToggle touch />}
          </AppHeader>
          <div className="flex min-h-0 flex-1">
            <main
              id="builder"
              tabIndex={-1}
              aria-label="Builder"
              className="@container/builder flex min-w-0 flex-1 flex-col outline-none"
            >
              <Tabs
                value={ui.domain}
                onValueChange={onTabChange}
                className="flex min-h-0 flex-1 flex-col"
                flush
              >
                <div className="flex flex-col gap-4 px-4 pt-5 pb-5 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <BuilderChain status={status} active={ui.domain} />
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <PresetButton title={activeTitle} onOpen={openPresets} />
                      {undo ? (
                        <div
                          className="flex shrink-0 motion-preset-fade items-center gap-2 text-sm"
                          data-testid="undo-bar"
                        >
                          <span className="text-muted-foreground">Config reset.</span>
                          <Button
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
                  </div>
                  <DomainTiles status={status} marked={marked} onActivate={openDomain} />
                </div>
                {codeMode && (
                  <div className="flex min-h-0 flex-1 flex-col px-6 pb-6">{pane("full")}</div>
                )}
                <div
                  id="configure"
                  hidden={codeMode}
                  className="overflow-x-clip px-4 pb-36 sm:px-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-12"
                >
                  <SchemaStatus state={schemaState} />
                  {starter && <Welcome onAdd={onWelcomeAdd} onPresets={openPresets} />}
                  {DOMAINS.map((d) => (
                    <TabsContent
                      key={d.id}
                      value={d.id}
                      keepMounted
                      className="motion-duration-300 data-ending-style:hidden data-[activation-direction=left]:motion-preset-slide-right-sm data-[activation-direction=none]:motion-preset-fade data-[activation-direction=right]:motion-preset-slide-left-sm"
                      data-testid={`panel-${d.id}`}
                    >
                      {visited.has(d.id) && d.id === "project" && (
                        <ProjectSection
                          project={config.project}
                          githubSettings={config.github}
                          gitlabSettings={config.gitlab}
                          github={uses(config, "github")}
                          gitlab={uses(config, "gitlab")}
                          update={edit}
                        />
                      )}
                      {visited.has(d.id) && d.id === "services" && (
                        <ServicesSection
                          applications={config.applications}
                          composes={config.composes}
                          devExists={config.project.dev}
                          update={edit}
                        />
                      )}
                      {visited.has(d.id) && d.id === "databases" && (
                        <DatabasesSection
                          items={config.databases}
                          devExists={config.project.dev}
                          backupsEnabled={config.backups.enabled}
                          update={edit}
                        />
                      )}
                      {visited.has(d.id) && d.id === "backups" && (
                        <BackupsSection
                          backups={config.backups}
                          targets={
                            config.databases.filter((db) => db.backup && db.engine !== "redis")
                              .length
                          }
                          update={edit}
                        />
                      )}
                      {visited.has(d.id) && d.id === "notifications" && (
                        <NotificationsSection items={config.notifications} update={edit} />
                      )}
                      {visited.has(d.id) && d.id === "resources" && (
                        <Suspense fallback={<ResourcesSkeleton count={config.resources.length} />}>
                          <ResourcesSection
                            resources={config.resources}
                            update={edit}
                            getConfig={getConfig}
                            pickerRequest={pickerRequest}
                          />
                        </Suspense>
                      )}
                    </TabsContent>
                  ))}
                </div>
              </Tabs>
            </main>
            {desktop ? (
              <SideColumn
                ui={ui}
                actions={actions}
                notice={notice}
                files={fileList}
                preview={pane("preview")}
                summary={summaryStrip}
                onShowShortcuts={showHelp}
                onModeChange={setMode}
                onSideChange={setSide}
                onWidthChange={setWidth}
              />
            ) : (
              <MobileBar
                fileCount={files.length}
                actions={actions}
                notice={notice}
                sheet={sheet}
                onSheetChange={setSheet}
                list={fileList}
                code={pane("preview")}
                summary={summaryStrip}
              />
            )}
          </div>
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
          {presetsLoaded && (
            <Suspense fallback={null}>
              <PresetDialog
                open={presetsOpen}
                onOpenChange={setPresetsOpen}
                activeId={activePreset?.id}
                onSelect={selectPreset}
              />
            </Suspense>
          )}
        </div>
        <AboutSection />
      </ResourceEnvContext.Provider>
    </ProviderSchemaProvider>
  );
}
