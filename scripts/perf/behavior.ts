/**
 * Checks the behavior that the lazy URL write and the deferred preview must keep.
 *
 * 1. Run `bun run build`.
 * 2. Run `bunx vite preview --port 4317 --strictPort`.
 * 3. Run `bun scripts/perf/behavior.ts [--url http://localhost:4317]`.
 *
 * The script exits with code 1 when a check fails.
 */
import { parseArgs } from "node:util";

import { strFromU8, unzipSync } from "fflate";
import { type BrowserContext, chromium, type Page } from "playwright-core";

const { values: args } = parseArgs({
  options: { url: { type: "string", default: "http://localhost:4317" } },
});

const CHROME = process.env.CHROME ?? "/run/current-system/sw/bin/google-chrome-stable";
const BASE = args.url ?? "http://localhost:4317";
const results: { name: string; ok: boolean; detail: string }[] = [];
const errors: string[] = [];

function check(name: string, ok: boolean, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
}

async function open(context: BrowserContext, url = BASE): Promise<Page> {
  const page = await context.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: "load" });
  await page.getByTestId("project-name").waitFor();
  return page;
}

const nameField = (page: Page) => page.getByTestId("project-name");
const code = (page: Page) => page.getByTestId("code-region").innerText();
const presetStatus = (page: Page) => page.getByTestId("preset-status").innerText();

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ["clipboard-read", "clipboard-write"],
  acceptDownloads: true,
});

// Typing keeps the focus and the caret.
{
  const page = await open(context);
  await nameField(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("-abc", { delay: 30 });
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("Z", { delay: 30 });
  await page.waitForTimeout(400);
  const state = await page.evaluate(() => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement
      ? { id: el.id, value: el.value, caret: el.selectionStart }
      : { id: el?.id ?? "", value: "", caret: -1 };
  });
  check(
    "typing keeps focus and caret",
    state.id === "project-name" && state.value === "myZ-project-abc" && state.caret === 3,
    JSON.stringify(state),
  );
  check("the preview shows the typed name", (await code(page)).includes("myZ-project-abc"));
  check(
    "changed-line highlights show",
    (await page.locator("[data-testid='code-region'] .line-changed").count()) > 0,
  );

  // A reload after the URL write keeps the state.
  await page.waitForTimeout(600);
  const url = page.url();
  check("the URL holds the config after the quiet time", url.includes("c=1."), url);
  await page.reload({ waitUntil: "load" });
  await nameField(page).waitFor();
  check(
    "a reload after the write keeps the state",
    (await nameField(page).inputValue()) === "myZ-project-abc",
  );

  // A reload in the quiet time keeps the state (the write on pagehide).
  await nameField(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("q");
  await page.reload({ waitUntil: "load" });
  await nameField(page).waitFor();
  const afterQuickReload = await nameField(page).inputValue();
  check(
    "a reload in the quiet time keeps the state",
    afterQuickReload === "myZ-project-abcq",
    afterQuickReload,
  );

  // An invalid value keeps its text and the error, and the preview keeps the last valid value.
  const valid = await nameField(page).inputValue();
  await nameField(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await page.getByTestId("project-description").click();
  await page.waitForTimeout(300);
  const invalid = await nameField(page).getAttribute("aria-invalid");
  check(
    "an invalid value keeps its text and shows the error",
    invalid === "true" &&
      (await nameField(page).inputValue()) === `${valid}!` &&
      (await page.locator("#project-name-error").count()) === 1,
  );
  check("the preview keeps the last valid value", (await code(page)).includes(`"${valid}"`));
  await page.close();
}

// Back and forward.
{
  const page = await open(context);
  await page.getByTestId("preset-open").click();
  await page.getByTestId("preset-github-app").click();
  await page.waitForTimeout(100);
  await page.getByTestId("preset-open").click();
  await page.getByTestId("preset-docker-app").click();
  await page.waitForTimeout(300);
  await nameField(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("-edit");
  await page.waitForTimeout(600);
  await page.goBack();
  await page.waitForTimeout(400);
  const back = await presetStatus(page);
  check("back shows the previous preset", back.includes("GitHub app"), back);
  await page.goForward();
  await page.waitForTimeout(400);
  check(
    "forward shows the edit again",
    (await nameField(page).inputValue()) === "my-project-edit",
    await nameField(page).inputValue(),
  );
  await page.close();
}

// A damaged URL falls back to the default config.
{
  const page = await open(context, `${BASE}/?c=1.garbage!!`);
  check("a damaged URL falls back", (await nameField(page).inputValue()) === "my-project");
  await page.close();
}

// Copy link gives the current state, also in the quiet time.
{
  const page = await open(context);
  await nameField(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("-link");
  await page.getByTestId("copy-link").click();
  await page.waitForTimeout(200);
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const other = await open(context, link);
  check(
    "copy link gives the current state",
    (await nameField(other).inputValue()) === "my-project-link",
    link,
  );
  await other.close();

  // The zip holds the current state, also in the quiet time.
  await nameField(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("-zip");
  const download = page.waitForEvent("download");
  await page.getByTestId("download-zip").click();
  const file = await (await download).path();
  const entries = unzipSync(new Uint8Array(await Bun.file(file).arrayBuffer()));
  const project = entries["project.tf"];
  check(
    "the zip holds the current state",
    project !== undefined && strFromU8(project).includes('"my-project-link-zip"'),
  );
  await page.close();
}

check("no console errors", errors.length === 0, errors.join(" | "));
await browser.close();
if (results.some((r) => !r.ok)) process.exit(1);
