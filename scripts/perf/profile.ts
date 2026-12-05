/**
 * Ranks the hot spots of a keystroke with a CPU profile.
 *
 * 1. Run `bunx vite build --minify false --outDir dist-profile`.
 * 2. Run `bunx vite preview --outDir dist-profile --port 4318 --strictPort`.
 * 3. Run `bun scripts/perf/profile.ts [--url http://localhost:4318] [--field project-name]`.
 *
 * The output gives the inclusive time of each function in the profile window, in ms.
 * With `--trace`, the output gives the time of each main-thread trace event instead (style, layout, paint).
 */
import { parseArgs } from "node:util";

import { chromium } from "playwright-core";
import { z } from "zod";

const { values: args } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:4318" },
    field: { type: "string", default: "project-name" },
    throttle: { type: "string", default: "4" },
    top: { type: "string", default: "45" },
    trace: { type: "boolean", default: false },
    css: { type: "string" },
  },
});

const CHROME = process.env.CHROME ?? "/run/current-system/sw/bin/google-chrome-stable";

interface ProfileNode {
  id: number;
  callFrame: { functionName: string; url: string; lineNumber: number };
  children?: number[];
}
const TraceEvent = z.object({
  name: z.string(),
  ph: z.string(),
  pid: z.number(),
  tid: z.number(),
  dur: z.number().optional(),
  args: z.object({ name: z.string().optional() }).optional(),
});
type TraceEvent = z.infer<typeof TraceEvent>;

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(args.throttle) });
await page.goto(args.url ?? "", { waitUntil: "load" });
if (args.css) await page.addStyleTag({ content: args.css });
await page.getByTestId("preset-full-stack").click();
await page.waitForTimeout(1500);
const field = args.field ?? "project-name";
if (field.startsWith("applications-0")) {
  await page.locator("#applications-0-toggle").click();
  await page.waitForTimeout(500);
}
await page.getByTestId(field).click();
await page.keyboard.press("ControlOrMeta+a");
await page.waitForTimeout(500);

if (args.trace) {
  const events: TraceEvent[] = [];
  cdp.on("Tracing.dataCollected", ({ value }) => events.push(...z.array(TraceEvent).parse(value)));
  await cdp.send("Tracing.start", {
    categories: "devtools.timeline,disabled-by-default-devtools.timeline",
    transferMode: "ReportEvents",
  });
  await page.keyboard.type("abcdefghijklmnopqrst", { delay: 100 });
  await page.waitForTimeout(800);
  const done = new Promise((resolve) => cdp.once("Tracing.tracingComplete", resolve));
  await cdp.send("Tracing.end");
  await done;
  await browser.close();
  const main = new Set(
    events
      .filter((e) => e.ph === "M" && e.name === "thread_name" && e.args?.name === "CrRendererMain")
      .map((e) => `${e.pid}:${e.tid}`),
  );
  const totals = new Map<string, number>();
  for (const e of events) {
    if (e.ph !== "X" || !e.dur || !main.has(`${e.pid}:${e.tid}`)) continue;
    totals.set(e.name, (totals.get(e.name) ?? 0) + e.dur);
  }
  for (const [k, v] of [...totals].toSorted((x, y) => y[1] - x[1]).slice(0, Number(args.top))) {
    console.log((v / 1000).toFixed(1).padStart(8), k);
  }
  process.exit(0);
}

await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
await cdp.send("Profiler.start");
await page.keyboard.type("abcdefghijklmnopqrst", { delay: 100 });
await page.waitForTimeout(800);
const { profile } = await cdp.send("Profiler.stop");
await browser.close();

const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map<number, number>();
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const self = new Map<number, number>();
(profile.samples ?? []).forEach((id, i) =>
  self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas?.[i] ?? 0)),
);

const label = (n: ProfileNode) => {
  const file = n.callFrame.url.split("/").pop() ?? "";
  return `${n.callFrame.functionName || "(anonymous)"} ${file}:${n.callFrame.lineNumber + 1}`;
};

const inclusive = new Map<string, number>();
const selfBy = new Map<string, number>();
let total = 0;
let idle = 0;
for (const [id, us] of self) {
  const node = byId.get(id);
  if (!node) continue;
  total += us;
  if (node.callFrame.functionName === "(idle)") idle += us;
  selfBy.set(label(node), (selfBy.get(label(node)) ?? 0) + us);
  const seen = new Set<string>();
  for (let cur: number | undefined = id; cur !== undefined; cur = parent.get(cur)) {
    const n = byId.get(cur);
    if (!n) break;
    const key = label(n);
    if (seen.has(key)) continue;
    seen.add(key);
    inclusive.set(key, (inclusive.get(key) ?? 0) + us);
  }
}

const top = Number(args.top);
const ms = (us: number) => (us / 1000).toFixed(1).padStart(8);
console.log(`window ${ms(total)} ms, idle ${ms(idle)} ms, busy ${ms(total - idle)} ms`);
console.log("\n-- inclusive --");
for (const [k, v] of [...inclusive].toSorted((a, b) => b[1] - a[1]).slice(0, top))
  console.log(ms(v), k);
console.log("\n-- self --");
for (const [k, v] of [...selfBy].toSorted((a, b) => b[1] - a[1]).slice(0, 25))
  console.log(ms(v), k);
