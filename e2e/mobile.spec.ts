import type { Page } from "@playwright/test";

import { DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { summarize } from "@/lib/summary";

import { codeRegion, expect, expectPreview, fileOf, open, test } from "./fixtures";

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

/** The visible buttons and links that are smaller than the minimum tap target. */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("button, a[href], [role='tab']")) {
      if (!el.checkVisibility() || el.classList.contains("sr-only")) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      if (box.width >= min && box.height >= min) continue;
      const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? "";
      out.push(`${name} (${Math.round(box.width)}x${Math.round(box.height)})`);
    }
    return out;
  }, MIN_TARGET);
}

test.describe("mobile layout", () => {
  test("the Configure and Files switch shows one view at a time", async ({ page }) => {
    await open(page);
    const nav = page.getByRole("navigation", { name: "View" });
    const configure = nav.getByRole("button", { name: "Configure" });
    const filesButton = nav.getByRole("button", { name: /^Files/ });
    const resources = summarize(generate(DEFAULT_CONFIG)).resources;

    await expect(filesButton).toHaveText(`Files · ${resources} resources`);
    await expect(configure).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Project name", { exact: true })).toBeVisible();
    await expect(codeRegion(page)).toBeHidden();

    await filesButton.click();
    await expect(filesButton).toHaveAttribute("aria-pressed", "true");
    await expect(codeRegion(page)).toBeVisible();
    await expect(page.getByLabel("Project name", { exact: true })).toBeHidden();
    await expectPreview(page, fileOf(DEFAULT_CONFIG, "project.tf"));

    await configure.click();
    await expect(page.getByLabel("Project name", { exact: true })).toBeVisible();
    await expect(codeRegion(page)).toBeHidden();
  });

  test("the files button shows the resource count of the config", async ({ page }) => {
    await open(page);
    await page.getByTestId("preset-full-stack").click();
    const resources = summarize(generate(FULL_STACK)).resources;
    await expect(page.getByTestId("view-preview")).toHaveText(`Files · ${resources} resources`);
  });

  test("the bottom bar stays at the bottom of the screen", async ({ page }) => {
    await open(page, FULL_STACK);
    const download = page.getByRole("button", { name: /Download \.zip/ });
    const height = page.viewportSize()?.height ?? 0;
    for (const y of [0, 2000, 100_000]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await expect(download).toBeInViewport();
      const box = await page.getByRole("navigation", { name: "View" }).boundingBox();
      expect(box).not.toBeNull();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan(height - 40);
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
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
      await page.getByTestId("preset-full-stack").click();
      await page.getByRole("button", { name: /^web ?, application/ }).click();
      await page.getByRole("button", { name: /^web-stack ?, compose service/ }).click();
      await page.getByRole("button", { name: /^ops ?, notification/ }).click();
      await expectNoHorizontalScroll(page);
      await page.getByTestId("view-preview").click();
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

  // Finding: on a phone the primary actions are 32 to 36 px high (Download .zip and Copy link
  // h-9, the Configure and Files switch h-8). The fix needs a touch size variant in
  // src/components/ui, which is a design decision. The annotation lists each small target.
  test.fixme("tap targets of the primary actions are at least 44 px", async ({ page }) => {
    await open(page);
    const small = await smallTargets(page);
    test.info().annotations.push({
      type: "small tap targets",
      description: small.length > 0 ? small.join("; ") : "none",
    });
    const primary = [
      page.getByRole("button", { name: /Download \.zip/ }),
      page.getByRole("button", { name: "Copy link" }),
      page.getByTestId("view-form"),
      page.getByTestId("view-preview"),
    ];
    const sizes: string[] = [];
    for (const target of primary) {
      const box = await target.boundingBox();
      if (!box || box.height < MIN_TARGET || box.width < MIN_TARGET) {
        sizes.push(
          `${await target.innerText()} ${Math.round(box?.width ?? 0)}x${Math.round(box?.height ?? 0)}`,
        );
      }
    }
    expect(sizes, "primary actions smaller than 44 px").toEqual([]);
  });
});
