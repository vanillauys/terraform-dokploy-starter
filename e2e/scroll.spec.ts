import type { Page } from "@playwright/test";

import { DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";

import { expect, open, test } from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;

/** The scroll offsets of the window and of the form pane. */
function offsets(page: Page): Promise<{ window: number; pane: number }> {
  return page.evaluate(() => ({
    window: window.scrollY,
    pane: document.getElementById("configure")?.scrollTop ?? 0,
  }));
}

/** The larger offset: the desktop layout scrolls the pane, the mobile layout scrolls the window. */
async function offset(page: Page): Promise<number> {
  const o = await offsets(page);
  return Math.max(o.window, o.pane);
}

test.describe("scroll position", () => {
  test("an edit does not move the page to the top", async ({ page, isMobile }) => {
    // Bug on origin/master: src/routes/index.tsx calls navigate() without resetScroll: false, so
    // each edit scrolls the window to the top. The desktop layout scrolls the form pane, not the
    // window, so only the mobile layout shows the bug. The branch feat/seo-meta has the fix.
    test.fixme(isMobile, "Each edit scrolls the window to the top. Fixed on feat/seo-meta.");
    await open(page, FULL_STACK);

    const backups = page.getByRole("switch", { name: "Back up databases to S3" });
    await backups.scrollIntoViewIfNeeded();
    const beforeToggle = await offset(page);
    expect(beforeToggle).toBeGreaterThan(500);
    await backups.click();
    await expect(backups).not.toBeChecked();
    await expect.poll(() => offset(page)).toBeGreaterThan(beforeToggle - 50);

    const add = page.getByRole("button", { name: "Add a database" });
    await add.scrollIntoViewIfNeeded();
    const beforeAdd = await offset(page);
    await add.click();
    await expect(page.locator(`#databases-${FULL_STACK.databases.length}-name`)).toBeFocused();
    await expect.poll(() => offset(page)).toBeGreaterThan(beforeAdd - 50);

    const bucket = page.getByLabel("Bucket", { exact: true });
    await page.getByRole("switch", { name: "Back up databases to S3" }).click();
    await bucket.scrollIntoViewIfNeeded();
    const beforeType = await offset(page);
    await bucket.fill("scroll-test");
    await bucket.press("End");
    await page.keyboard.type("-x");
    await expect(bucket).toHaveValue("scroll-test-x");
    await expect.poll(() => offset(page)).toBeGreaterThan(beforeType - 50);
  });
});
