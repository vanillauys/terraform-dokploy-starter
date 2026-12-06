import { deflateSync, strToU8 } from "fflate";

import { DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { decodeConfig } from "@/lib/url-state";

import {
  choosePreset,
  expect,
  expectPreview,
  fileOf,
  open,
  openFile,
  openPart,
  searchOf,
  test,
  watch,
} from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

test.describe("URL state", () => {
  test("a reload after edits gives the same config", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.getByLabel("Project name", { exact: true }).fill("reload-me");
    await openPart(page, "backups");
    await page.getByRole("switch", { name: "Back up databases to S3" }).click();
    const expected = {
      ...FULL_STACK,
      project: { ...FULL_STACK.project, name: "reload-me" },
      backups: { ...FULL_STACK.backups, enabled: false },
    };
    await expect.poll(() => decodeConfig(searchOf(page))).toEqual(expected);

    await page.reload();
    // The layout state keeps the Backups part open after the reload.
    await expect(page.getByRole("switch", { name: "Back up databases to S3" })).not.toBeChecked();
    await openPart(page, "project");
    await expect(page.getByLabel("Project name", { exact: true })).toHaveValue("reload-me");
    await expectPreview(page, fileOf(expected, "project.tf"));
    expect(decodeConfig(searchOf(page))).toEqual(expected);
  });

  test("a copied link in a new browser context gives the same files", async ({
    page,
    browser,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, FULL_STACK);
    await page.getByLabel("Description", { exact: true }).fill("Shared by link");
    const expected = {
      ...FULL_STACK,
      project: { ...FULL_STACK.project, description: "Shared by link" },
    };
    await expect.poll(() => decodeConfig(searchOf(page))).toEqual(expected);

    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toBe(page.url());

    const other = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const fresh = await other.newPage();
    const problems: string[] = [];
    watch(fresh, problems);
    await fresh.goto(link);
    for (const file of generate(expected)) {
      await openFile(fresh, file.path);
      await expectPreview(fresh, file);
    }
    expect(problems).toEqual([]);
    await other.close();
  });

  const damaged: [string, string][] = [
    ["an empty value", ""],
    ["the prefix only", "1."],
    ["a value that is not base64", "1.%%%%"],
    ["base64 that is not deflate", "1.SGVsbG8gd29ybGQ"],
    ["deflate that is not JSON", `1.${base64Url(deflateSync(strToU8("not json")))}`],
    ["an unknown version", `2.${base64Url(deflateSync(strToU8("{}")))}`],
    ["a number", "12345"],
    ["a JSON object", '{"a":1}'],
  ];
  for (const [what, value] of damaged) {
    test(`${what} in c gives the default config`, async ({ page }) => {
      await page.goto(`/?c=${encodeURIComponent(value)}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByLabel("Project name", { exact: true })).toHaveValue("my-project");
      await expectPreview(page, fileOf(DEFAULT_CONFIG, "project.tf"));
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }

  test("JSON with wrong fields keeps the valid fields", async ({ page }) => {
    const json = JSON.stringify({
      project: { name: "!!bad", description: "Kept" },
      applications: "not a list",
      databases: [{ engine: "oracle", name: "db1" }],
    });
    await page.goto(`/?c=1.${base64Url(deflateSync(strToU8(json)))}`);
    await expect(page.getByLabel("Project name", { exact: true })).toHaveValue("my-project");
    await expect(page.getByLabel("Description", { exact: true })).toHaveValue("Kept");
    await openPart(page, "databases");
    await expect(page.getByRole("list", { name: "Databases" }).getByRole("listitem")).toHaveCount(
      1,
    );
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("db1");
  });

  test("a very long c is dropped", async ({ page }) => {
    // A server refuses a URL of this size (vite preview: 431), so the test changes the URL in the page.
    await open(page, FULL_STACK);
    await page.evaluate(
      (c) => {
        history.pushState(history.state, "", `/?c=${c}`);
        dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
      },
      `1.${"A".repeat(25_000)}`,
    );
    await expect(page.getByLabel("Project name", { exact: true })).toHaveValue("my-project");
    await expectPreview(page, fileOf(DEFAULT_CONFIG, "project.tf"));
  });

  test("a text edit replaces the history entry and a preset adds one", async ({ page }) => {
    await open(page);
    const before = await page.evaluate(() => history.length);
    await page.getByLabel("Description", { exact: true }).fill("One");
    await page.getByLabel("Description", { exact: true }).fill("Two");
    await expect.poll(() => decodeConfig(searchOf(page)).project.description).toBe("Two");
    expect(await page.evaluate(() => history.length)).toBe(before);
    await choosePreset(page, "compose");
    await expect.poll(() => page.evaluate(() => history.length)).toBe(before + 1);
  });
});
