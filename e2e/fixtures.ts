import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";

import { expect, type Locator, type Page, test as base } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";

import type { Config } from "@/lib/config";
import { type GeneratedFile, generate as generateFiles } from "@/lib/generator";
import { PROVIDER_ADDRESS, type ProviderSchema, SchemaFile } from "@/lib/schema";
import { encodeConfig } from "@/lib/url-state";

/** The provider schema that the page loads, from `public/schemas/`. */
export const SCHEMA: ProviderSchema = SchemaFile.parse(
  JSON.parse(
    readFileSync(new URL("../public/schemas/schema-v1.13.0.json", import.meta.url), "utf8"),
  ),
).provider_schemas[PROVIDER_ADDRESS];

/** The files of a config with the schema, as the page writes them. */
export function generate(config: Config): GeneratedFile[] {
  return generateFiles(config, { schema: SCHEMA });
}

/** Collects each console error, page error, and failed request of a page. */
export function watch(page: Page, problems: string[]): void {
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("requestfailed", (request) => {
    // A blob URL is the zip download. The browser stops the request when the download starts.
    if (request.url().startsWith("blob:")) return;
    problems.push(`request failed: ${request.url()} ${request.failure()?.errorText ?? ""}`);
  });
}

interface Fixtures {
  /** The problems of the page. Each test fails if the list is not empty at the end. */
  problems: string[];
}

export const test = base.extend<Fixtures>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      watch(page, problems);
      await use(problems);
      expect(problems, "console errors, page errors, and failed requests").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** The URL of the configurer for a config. */
export function urlOf(config: Config): string {
  const c = encodeConfig(config);
  return c === undefined ? "/" : `/?c=${c}`;
}

/** Opens the configurer and waits until it shows. */
export async function open(page: Page, config?: Config): Promise<void> {
  await page.goto(config ? urlOf(config) : "/");
  await expect(page.getByRole("heading", { level: 1, name: "Dokploy Starter" })).toBeVisible();
}

/** The text that the preview must show for a file: the content without the last newline. */
export function shown(file: GeneratedFile): string {
  return file.content.replace(/\n$/, "");
}

export function fileOf(config: Config, path: string): GeneratedFile {
  const file = generate(config).find((f) => f.path === path);
  if (!file) throw new Error(`generate() gives no ${path}`);
  return file;
}

/** The code region of the preview. */
export function codeRegion(page: Page): Locator {
  return page.getByTestId("code-region");
}

/** Waits until the code view shows a file with exactly this text. */
export async function expectPreview(page: Page, file: GeneratedFile): Promise<void> {
  await expect(codeRegion(page)).toHaveAttribute("aria-label", `Contents of ${file.path}`);
  await expect.poll(() => codeRegion(page).locator("pre").innerText()).toBe(shown(file));
}

/** The parts of the build, in the order of the tiles. */
export type Part = "project" | "services" | "databases" | "backups" | "notifications" | "resources";

/** The tile of a part. */
export function tile(page: Page, part: Part): Locator {
  return page.getByTestId(`tile-${part}`);
}

/** The panel of a part. */
export function panel(page: Page, part: Part): Locator {
  return page.getByTestId(`panel-${part}`);
}

/** Opens the panel of a part with a click on its tile. */
export async function openPart(page: Page, part: Part): Promise<void> {
  await tile(page, part).click();
  await expect(tile(page, part)).toHaveAttribute("aria-selected", "true");
  await expect(panel(page, part)).toBeVisible();
}

/** Loads a preset from the preset dialog. */
export async function choosePreset(page: Page, id: string): Promise<void> {
  await page.getByTestId("preset-open").click();
  await page.getByTestId(`preset-${id}`).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** Opens a file from the Files list of the side column. The main area shows its code. */
export async function openFile(page: Page, path: string): Promise<void> {
  const entry = page.getByTestId(`file-tab-${path}`);
  if (!(await entry.isVisible())) await page.getByTestId("side-files").click();
  await entry.click();
  await expect(codeRegion(page)).toHaveAttribute("aria-label", `Contents of ${path}`);
}

/** The paths in the Files list of the side column, in order. */
export async function listedFiles(page: Page): Promise<string[]> {
  // A config with extra resources waits for the provider schema before it lists the files.
  await expect(page.getByTestId("files-pending")).toHaveCount(0);
  if (!(await page.getByTestId("file-list").isVisible())) {
    await page.getByTestId("side-files").click();
  }
  await expect(page.getByTestId("file-list").getByRole("button").first()).toBeVisible();
  const ids = await page
    .getByTestId("file-list")
    .getByRole("button")
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-testid") ?? ""));
  return ids.map((id) => id.replace(/^file-tab-/, ""));
}

/** Clicks the download button and returns the file name and the files in the zip. */
export async function download(page: Page): Promise<{ name: string; files: Map<string, string> }> {
  const [event] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Download \.zip/ }).click(),
  ]);
  const path = await event.path();
  const entries = unzipSync(new Uint8Array(await readFile(path)));
  const files = new Map(Object.entries(entries).map(([name, bytes]) => [name, strFromU8(bytes)]));
  return { name: event.suggestedFilename(), files };
}

/** The files of a config as a map from path to content. */
export function filesOf(config: Config): Map<string, string> {
  return new Map(generate(config).map((f) => [f.path, f.content]));
}

/** The config that the current URL holds, decoded by the app code. */
export function searchOf(page: Page): string | undefined {
  return new URL(page.url()).searchParams.get("c") ?? undefined;
}
