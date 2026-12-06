/**
 * Measures the input latency of the configurer in a production build.
 *
 * 1. Run `bun run build`.
 * 2. Run `bunx vite preview --port 4317 --strictPort`.
 * 3. Run `bun scripts/perf/measure.ts [--url http://localhost:4317] [--runs 2] [--json out.json]`.
 *
 * Set CHROME to use a different browser binary. Each value is in ms.
 *
 * - `paint`: from the event to the end of the next frame on the main thread. It includes the wait
 *   for the next frame (0 to 16.7 ms at 60 Hz).
 * - `work`: `paint` without the wait for the frame: the event handling plus the frame work.
 * - `inp`: the Event Timing duration of each interaction (the INP view). It includes the
 *   presentation, has a step of 8 ms, and the browser reports only values of 16 ms or more.
 */
import { parseArgs } from "node:util";

import { chromium, type Page } from "playwright-core";

import type { Config } from "@/lib/config";
import { PRESETS } from "@/lib/presets";
import { value as v } from "@/lib/resources/model";
import { encodeConfig } from "@/lib/url-state";

const { values: args } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:4317" },
    runs: { type: "string", default: "2" },
    json: { type: "string" },
    throttle: { type: "string", default: "1,4" },
  },
});

const CHROME = process.env.CHROME ?? "/run/current-system/sw/bin/google-chrome-stable";
const BASE = args.url ?? "http://localhost:4317";
const RUNS = Number(args.runs);
const TEXT = "abcdefghijklmnopqrstuvwxyz0123";
const KEY_DELAY = 100;

/** The app-extras preset with 11 more ports: 15 extra resources and an extra map on the app. */
function extrasConfig(): string {
  const base = PRESETS.find((p) => p.id === "app-extras")?.config;
  if (base === undefined) throw new Error("The app-extras preset is gone.");
  const ports = Array.from({ length: 11 }, (_, i) => ({
    key: `port${i + 1}`,
    type: "dokploy_port",
    name: `port${i + 1}`,
    attributes: {
      application_id: v.ref({ kind: "application", index: 0 }),
      published_port: v.number(9200 + i),
      target_port: v.number(9200 + i),
    },
  }));
  const config: Config = { ...base, resources: [...base.resources, ...ports] };
  return `/?c=${encodeConfig(config) ?? ""}`;
}

interface Sample {
  type: string;
  paint: number;
  work: number;
}

interface Store {
  samples: Sample[];
  inp: { id: number; duration: number }[];
  longTasks: number[];
  lcp: number;
  fcp: number;
}

declare global {
  interface Window {
    perfStore: Store;
  }
}

/** Runs in the page before its scripts. */
function probe() {
  const store: Store = { samples: [], inp: [], longTasks: [], lcp: 0, fcp: 0 };
  window.perfStore = store;
  const channel = new MessageChannel();
  const queue: (() => void)[] = [];
  channel.port1.addEventListener("message", () => queue.shift()?.());
  channel.port1.start();
  let current: { type: string; start: number; handled: number } | undefined;
  for (const type of ["keydown", "click"]) {
    window.addEventListener(
      type,
      (event) => {
        const record = { type, start: event.timeStamp, handled: performance.now() };
        current = record;
        requestAnimationFrame((frameStart) => {
          queue.push(() => {
            const paint = performance.now() - record.start;
            store.samples.push({
              type,
              paint,
              work: paint - Math.max(0, frameStart - record.handled),
            });
          });
          channel.port2.postMessage(0);
        });
      },
      { capture: true },
    );
  }
  // A bubble listener on the window runs after the React root listener, so it marks the end of the handling.
  for (const type of ["keydown", "input", "click"]) {
    window.addEventListener(type, () => {
      if (current) current.handled = performance.now();
    });
  }
  const eventOptions: PerformanceObserverInit & { durationThreshold: number } = {
    type: "event",
    buffered: true,
    durationThreshold: 16,
  };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e instanceof PerformanceEventTiming && e.interactionId) {
        store.inp.push({ id: e.interactionId, duration: e.duration });
      }
    }
  }).observe(eventOptions);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) store.longTasks.push(e.duration);
  }).observe({ type: "longtask", buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) store.lcp = e.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.name === "first-contentful-paint") store.fcp = e.startTime;
    }
  }).observe({ type: "paint", buffered: true });
}

const read = (page: Page) => page.evaluate(() => window.perfStore);

const clear = (page: Page) =>
  page.evaluate(() => {
    window.perfStore.samples.length = 0;
    window.perfStore.inp.length = 0;
    window.perfStore.longTasks.length = 0;
  });

const round = (n: number) => Math.round(n * 10) / 10;

function stats(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (q: number) => sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)] ?? 0;
  return { median: round(at(0.5)), p95: round(at(0.95)), max: round(sorted.at(-1) ?? 0) };
}

/** The longest Event Timing entry of each interaction. */
function interactions(inp: Store["inp"]): number[] {
  const byId = new Map<number, number>();
  for (const e of inp) byId.set(e.id, Math.max(byId.get(e.id) ?? 0, e.duration));
  return [...byId.values()];
}

function longTasks(list: number[]) {
  return {
    count: list.length,
    total: round(list.reduce((a, t) => a + t, 0)),
    max: round(Math.max(0, ...list)),
  };
}

async function settle(page: Page) {
  await page.waitForTimeout(600);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))));
}

async function typeInto(page: Page, testId: string) {
  const input = page.getByTestId(testId);
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await page.keyboard.press("ControlOrMeta+a");
  await settle(page);
  await clear(page);
  await page.keyboard.type(TEXT, { delay: KEY_DELAY });
  await settle(page);
  const s = await read(page);
  const keys = s.samples.filter((p) => p.type === "keydown");
  const inp = interactions(s.inp);
  return {
    keys: keys.length,
    paint: stats(keys.map((k) => k.paint)),
    work: stats(keys.map((k) => k.work)),
    inp: { ...stats(inp), reported: inp.length },
    longTasks: longTasks(s.longTasks),
  };
}

/** The time from one keystroke until the preview shows the new text. */
async function previewDelay(page: Page, testId: string, marker: string) {
  const input = page.getByTestId(testId);
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(marker.slice(0, -1));
  await settle(page);
  const wait = page.evaluate(
    (m) =>
      new Promise<number>((resolve) => {
        let start = 0;
        window.addEventListener("keydown", (e) => (start = e.timeStamp), {
          capture: true,
          once: true,
        });
        const check = () => {
          const region = document.querySelector("[data-testid='code-region']");
          if (start && region?.textContent?.includes(m)) resolve(performance.now() - start);
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      }),
    marker,
  );
  await page.waitForTimeout(50);
  await page.keyboard.type(marker.slice(-1));
  return round(await wait);
}

/** Opens a part of the builder with its tile, outside the measured time. */
async function show(page: Page, part: string) {
  await page.getByTestId(`tile-${part}`).click();
  await settle(page);
}

async function clickTime(page: Page, testId: string) {
  const target = page.getByTestId(testId);
  await target.scrollIntoViewIfNeeded();
  await settle(page);
  await clear(page);
  await target.click();
  await settle(page);
  const s = await read(page);
  const clicks = s.samples.filter((p) => p.type === "click");
  return {
    paint: round(Math.max(0, ...clicks.map((c) => c.paint))),
    work: round(Math.max(0, ...clicks.map((c) => c.work))),
    inp: round(Math.max(0, ...interactions(s.inp))),
    longTaskMax: round(Math.max(0, ...s.longTasks)),
  };
}

function loadInfo() {
  const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
  const scripts = performance
    .getEntriesByType("resource")
    .filter((e) => e instanceof PerformanceResourceTiming)
    .filter((e) => e.initiatorType === "script" || e.name.endsWith(".js"));
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- The function runs in the page, so it cannot use the outer scope.
  const kb = (list: PerformanceResourceTiming[], key: "transferSize" | "decodedBodySize") =>
    Math.round(list.reduce((a, e) => a + e[key], 0) / 1024);
  const before = scripts.filter((e) => e.startTime <= fcp);
  return {
    jsBeforeFcpKB: kb(before, "transferSize"),
    jsBeforeFcpDecodedKB: kb(before, "decodedBodySize"),
    jsTotalKB: kb(scripts, "transferSize"),
  };
}

async function measure(rate: number) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(probe);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate });

  await page.goto(BASE, { waitUntil: "load" });
  await page.getByTestId("preset-open").waitFor();
  await page.waitForTimeout(2000);
  const loaded = await read(page);
  const load = {
    ...(await page.evaluate(loadInfo)),
    fcp: Math.round(loaded.fcp),
    lcp: Math.round(loaded.lcp),
    longTasks: longTasks(loaded.longTasks),
  };

  await page.getByTestId("preset-open").click();
  await page.getByTestId("preset-full-stack").click();
  await settle(page);

  const runs = [];
  for (let run = 0; run < RUNS; run++) {
    // oxlint-disable-next-line no-await-in-loop -- The runs must not overlap.
    await show(page, "project");
    // oxlint-disable-next-line no-await-in-loop -- The runs must not overlap.
    const project = await typeInto(page, "project-name");
    // oxlint-disable-next-line no-await-in-loop -- The runs must not overlap.
    await show(page, "services");
    // oxlint-disable-next-line no-await-in-loop -- The runs must not overlap.
    if (run === 0) await page.locator("#applications-0-toggle").click();
    // oxlint-disable-next-line no-await-in-loop -- The runs must not overlap.
    const deep = await typeInto(page, "applications-0-env-1-value");
    runs.push({ project, deep });
  }

  // Typing in a resource form, on a config with 15 extra resources.
  await page.goto(`${BASE}${extrasConfig()}`, { waitUntil: "load" });
  await page.getByTestId("preset-open").waitFor();
  await show(page, "resources");
  await page.locator("#resources-3-toggle").click();
  await page.getByTestId("resources-3-attr-command").waitFor();
  await settle(page);
  const resourceRuns = [];
  for (let run = 0; run < RUNS; run++) {
    // oxlint-disable-next-line no-await-in-loop -- The runs must not overlap.
    resourceRuns.push(await typeInto(page, "resources-3-attr-command"));
  }

  await show(page, "project");
  const preview = await previewDelay(page, "project-name", "zqxjk");
  const toggle = await clickTime(page, "project-dev");
  const tile = await clickTime(page, "tile-databases");
  const addDatabase = await clickTime(page, "databases-add");
  await page.getByTestId("preset-open").click();
  const presetSwitch = await clickTime(page, "preset-databases");
  await page.getByTestId("side-files").click();
  const fileTab = await clickTime(page, "file-tab-variables.tf");
  const clicks = { toggle, tile, addDatabase, presetSwitch, fileTab };
  await browser.close();
  return { rate, load, runs, resourceRuns, previewMs: preview, clicks, errors };
}

const results = [];
for (const rate of (args.throttle ?? "1,4").split(",").map(Number)) {
  // oxlint-disable-next-line no-await-in-loop -- One browser at a time keeps the numbers clean.
  const result = await measure(rate);
  results.push(result);
  console.log(`\n=== CPU throttle ${rate}x ===`);
  console.log("load", JSON.stringify(result.load));
  result.runs.forEach((r, i) => {
    console.log(`run ${i + 1} project-name`, JSON.stringify(r.project));
    console.log(`run ${i + 1} deep field  `, JSON.stringify(r.deep));
  });
  result.resourceRuns.forEach((r, i) => {
    console.log(`run ${i + 1} resource form`, JSON.stringify(r));
  });
  console.log("preview update", result.previewMs);
  for (const [name, c] of Object.entries(result.clicks)) {
    console.log(`click ${name}`, JSON.stringify(c));
  }
  if (result.errors.length > 0) console.log("console errors", result.errors);
}
if (args.json) await Bun.write(args.json, JSON.stringify(results, null, 2));
