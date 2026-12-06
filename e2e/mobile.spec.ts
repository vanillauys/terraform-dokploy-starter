import type { Page } from "@playwright/test";

import { DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";

import {
  choosePreset,
  codeRegion,
  expect,
  expectPreview,
  fileOf,
  open,
  openPart,
  test,
  generate,
} from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
const MIN_TARGET = 44;

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(
    size.scroll,
    `scrollWidth ${size.scroll} > clientWidth ${size.client}`,
  ).toBeLessThanOrEqual(size.client);
}

/** The bounding box size of an element as "WxH", for a readable failure. */
async function sizeOf(page: Page, testId: string): Promise<{ w: number; h: number }> {
  const box = await page.getByTestId(testId).boundingBox();
  return { w: Math.round(box?.width ?? 0), h: Math.round(box?.height ?? 0) };
}

test.describe("mobile layout", () => {
  test("the Files button opens a sheet with the files and their code", async ({ page }) => {
    await open(page);
    const files = page.getByTestId("open-files");
    await expect(files).toHaveAccessibleName(`Files, ${generate(DEFAULT_CONFIG).length} files`);
    await expect(codeRegion(page)).toHaveCount(0);

    await files.click();
    const sheet = page.getByRole("dialog", { name: "Your Terraform files" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId("file-list").getByRole("button")).toHaveCount(
      generate(DEFAULT_CONFIG).length,
    );
    await expect(page.getByTestId("summary-resources").locator("dd")).toBeVisible();

    await sheet.getByTestId("file-tab-project.tf").click();
    await expectPreview(page, fileOf(DEFAULT_CONFIG, "project.tf"));
    await sheet.getByRole("button", { name: "All files" }).click();
    await expect(sheet.getByTestId("file-list")).toBeVisible();
    await sheet.getByRole("button", { name: "Close the files" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByLabel("Project name", { exact: true })).toBeVisible();
  });

  test("the tiles scroll in a strip and open one panel", async ({ page }) => {
    await open(page);
    const strip = page.getByRole("tablist", { name: "Parts of the build" });
    const overflow = await strip.evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
      snap: getComputedStyle(el).scrollSnapType,
    }));
    expect(overflow.scroll).toBeGreaterThan(overflow.client);
    expect(overflow.snap).toContain("x");
    await openPart(page, "notifications");
    await expect(page.getByTestId("tile-notifications")).toBeInViewport();
    await expectNoHorizontalScroll(page);
  });

  test("the bottom bar stays at the bottom of the screen", async ({ page }) => {
    await open(page, FULL_STACK);
    const download = page.getByRole("button", { name: /Download \.zip/ });
    const height = page.viewportSize()?.height ?? 0;
    for (const y of [0, 2000, 100_000]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await expect(download).toBeInViewport();
      const box = await page.getByTestId("export-bar").boundingBox();
      expect(box).not.toBeNull();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan(height - 2);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height + 1);
    }
  });

  test("the bottom bar does not hide the end of the page", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const last = page.getByRole("contentinfo").getByRole("link").last();
    await expect(last).toBeInViewport();
    const bar = await page.getByTestId("export-bar").boundingBox();
    const target = await last.boundingBox();
    expect((target?.y ?? 0) + (target?.height ?? 0)).toBeLessThanOrEqual(bar?.y ?? 0);
  });

  for (const width of [390, 320]) {
    test(`the page has no horizontal scroll at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      await expectNoHorizontalScroll(page);
      await choosePreset(page, "full-stack");
      await openPart(page, "services");
      await page.getByRole("button", { name: /^web, application/ }).click();
      await page.getByRole("button", { name: /^web-stack, compose service/ }).click();
      await openPart(page, "notifications");
      await page.getByRole("button", { name: /^ops, notification/ }).click();
      await expectNoHorizontalScroll(page);
      await page.getByTestId("open-files").click();
      await page.getByTestId("file-tab-services.tf").click();
      await expect(codeRegion(page)).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
  }

  test("the share button shows when the browser can share", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { value: () => Promise.resolve() });
    });
    await open(page);
    await expect(page.getByRole("button", { name: "Share the link" })).toBeVisible();
  });

  test("tap targets of the primary actions are at least 44 px", async ({ page }) => {
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      const small: string[] = [];
      for (const id of ["download-zip", "copy-link", "open-files", "theme-light", "theme-dark"]) {
        const { w, h } = await sizeOf(page, id);
        if (w < MIN_TARGET || h < MIN_TARGET) small.push(`${id} ${w}x${h} at ${width} px`);
      }
      await page.getByTestId("open-files").click();
      for (const id of ["sheet-close", "file-tab-project.tf"]) {
        const { w, h } = await sizeOf(page, id);
        if (w < MIN_TARGET || h < MIN_TARGET) small.push(`${id} ${w}x${h} at ${width} px`);
      }
      expect(small, "primary actions smaller than 44 px").toEqual([]);
    }
  });

  for (const width of [390, 320]) {
    test(`the Resources part fits at ${width} px, with 44 px primary targets`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      await openPart(page, "resources");
      await expectNoHorizontalScroll(page);
      const small: string[] = [];
      const check = async (id: string) => {
        const { w, h } = await sizeOf(page, id);
        if (w < MIN_TARGET || h < MIN_TARGET) small.push(`${id} ${w}x${h} at ${width} px`);
      };
      await check("resources-add");
      await check("resources-suggest-port");
      await page.getByTestId("resources-add").click();
      await expect(page.getByTestId("resource-picker")).toBeVisible();
      await expectNoHorizontalScroll(page);
      await check("picker-application");
      await page.getByTestId("resource-picker-input").fill("schedule");
      await page.getByTestId("picker-schedule").click();
      await expect(page.getByTestId("resource-picker")).toHaveCount(0);
      await expect(page.locator("#resources-0-name")).toBeVisible();
      await expectNoHorizontalScroll(page);
      await check("resources-add");
      expect(small, "primary actions smaller than 44 px").toEqual([]);
    });
  }
});
