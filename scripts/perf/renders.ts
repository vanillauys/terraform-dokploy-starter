/**
 * Counts the components that render for each key press, with the React DevTools hook.
 *
 * 1. Run `bunx vite build --minify false --outDir <dir>` (the names stay readable).
 * 2. Run `bunx vite preview --outDir <dir> --port 4318 --strictPort`.
 * 3. Run `bun scripts/perf/renders.ts [--url http://localhost:4318] [--field project-name]`.
 */
import { parseArgs } from "node:util";

import { chromium } from "playwright-core";

const { values: args } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:4318" },
    field: { type: "string", default: "project-name" },
    keys: { type: "string", default: "10" },
    top: { type: "string", default: "40" },
  },
});

const CHROME = process.env.CHROME ?? "/run/current-system/sw/bin/google-chrome-stable";

interface Fiber {
  type: unknown;
  flags: number;
  child: Fiber | null;
  sibling: Fiber | null;
  alternate: Fiber | null;
}

declare global {
  interface Window {
    renderCounts: Record<string, number>;
    commitCount: number;
    __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown;
  }
}

/** Runs in the page before React. A fake DevTools hook sees each commit. */
function hook() {
  window.renderCounts = {};
  window.commitCount = 0;
  const nameOf = (type: unknown): string | undefined => {
    if (typeof type === "function") return type.name || "(anonymous)";
    if (typeof type === "object" && type !== null) {
      if ("render" in type) return nameOf(type.render);
      if ("type" in type) return nameOf(type.type);
    }
    return undefined;
  };
  // A subtree that React skipped keeps its old child list, so the walk stops there. In the rest,
  // the PerformedWork flag (1) marks a component that ran in this commit.
  const walk = (fiber: Fiber | null) => {
    for (let f = fiber; f; f = f.sibling) {
      const name = nameOf(f.type);
      if (name && (f.alternate === null || (f.flags & 1) === 1)) {
        window.renderCounts[name] = (window.renderCounts[name] ?? 0) + 1;
      }
      if (f.alternate === null || f.child !== f.alternate.child) walk(f.child);
    }
  };
  // oxlint-disable-next-line no-underscore-dangle -- React reads the hook under this name.
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject: () => 1,
    onScheduleFiberRoot: () => {},
    onCommitFiberRoot: (_id: number, root: { current: Fiber }) => {
      window.commitCount++;
      walk(root.current);
    },
    onCommitFiberUnmount: () => {},
    onPostCommitFiberRoot: () => {},
    checkDCE: () => {},
  };
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(hook);
await page.goto(args.url ?? "", { waitUntil: "load" });
await page.getByTestId("preset-full-stack").click();
await page.waitForTimeout(1500);
const field = args.field ?? "project-name";
if (field.startsWith("applications-0")) {
  await page.locator("#applications-0-toggle").click();
  await page.waitForTimeout(500);
}
await page.getByTestId(field).click();
await page.keyboard.press("End");
await page.waitForTimeout(800);
await page.evaluate(() => {
  window.renderCounts = {};
  window.commitCount = 0;
});
const keys = Number(args.keys);
await page.keyboard.type("x".repeat(keys), { delay: 120 });
await page.waitForTimeout(800);
const { counts, commits } = await page.evaluate(() => ({
  counts: window.renderCounts,
  commits: window.commitCount,
}));
await browser.close();

const total = Object.values(counts).reduce((a, n) => a + n, 0);
console.log(`${keys} keys, ${commits} commits, ${(total / keys).toFixed(1)} renders per key`);
for (const [name, n] of Object.entries(counts)
  .toSorted((a, b) => b[1] - a[1])
  .slice(0, Number(args.top))) {
  console.log((n / keys).toFixed(1).padStart(6), name);
}
