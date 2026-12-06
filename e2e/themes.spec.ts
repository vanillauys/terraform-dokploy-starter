import { DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";

import { expect, open, test } from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;

test.describe("themes", () => {
  test("light and dark apply and survive a reload", async ({ page }) => {
    await open(page);
    const html = page.locator("html");
    await page.getByRole("button", { name: "Dark theme" }).click();
    await expect(html).toHaveClass(/\bdark\b/);
    await expect(page.getByRole("button", { name: "Dark theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.reload();
    await expect(html).toHaveClass(/\bdark\b/);
    await expect(page.getByRole("button", { name: "Dark theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("button", { name: "Light theme" }).click();
    await expect(html).toHaveClass(/\blight\b/);
    await page.reload();
    await expect(html).toHaveClass(/\blight\b/);
    await expect(html).not.toHaveClass(/\bdark\b/);
  });

  test("the system theme follows the color scheme of the device", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page);
    const html = page.locator("html");
    await expect(page.getByRole("button", { name: "System theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(html).toHaveClass(/\bdark\b/);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html).toHaveClass(/\blight\b/);

    await page.getByRole("button", { name: "Dark theme" }).click();
    await page.getByRole("button", { name: "System theme" }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "System theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(html).toHaveClass(/\blight\b/);
  });

  test("the dark theme shows on the first paint after a reload", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("theme", "dark");
      new MutationObserver((_, observer) => {
        if (document.body) {
          observer.disconnect();
          sessionStorage.setItem("first-class", document.documentElement.className);
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await open(page);
    expect(await page.evaluate(() => sessionStorage.getItem("first-class"))).toContain("dark");
  });

  test("reduced motion keeps each element visible and usable", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await page.getByTestId("preset-open").click();
    await page.getByTestId("preset-full-stack").click();
    await expect(page.getByTestId("preset-status")).toHaveText("Preset: Full stack");
    await page.getByTestId("tile-services").click();
    const items = page.getByRole("list", { name: "Applications" }).getByRole("listitem");
    await expect(items).toHaveCount(FULL_STACK.applications.length);
    for (const item of await items.all()) await expect(item).toBeVisible();
    await expect.poll(() => items.first().evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await page.getByRole("button", { name: /Download \.zip/ }).click();
    await expect(page.getByTestId("saved-panel")).toBeVisible();
    await expect
      .poll(() => page.getByTestId("saved-panel").evaluate((el) => getComputedStyle(el).opacity))
      .toBe("1");
  });
});
