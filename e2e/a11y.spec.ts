import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";

import { expect, open, test } from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
const THEMES = ["light", "dark"] as const;

/** Waits until each finite animation ends, so that axe sees the final colors. */
async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity,
      ),
  );
}

/** Runs axe and fails on each serious or critical violation. */
async function expectNoSeriousViolations(page: Page): Promise<void> {
  await settle(page);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const serious = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
    }));
  const minor = results.violations.filter((v) => v.impact !== "serious" && v.impact !== "critical");
  if (minor.length > 0) {
    test.info().annotations.push({
      type: "axe minor",
      description: minor.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}`).join("; "),
    });
  }
  expect(serious).toEqual([]);
}

async function setTheme(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
}

for (const theme of THEMES) {
  test.describe(`axe in the ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await setTheme(page, theme);
    });

    test("the default page", async ({ page }) => {
      await open(page);
      await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`));
      await expectNoSeriousViolations(page);
    });

    test("the full-stack preset with a list item open", async ({ page, isMobile }) => {
      await open(page, FULL_STACK);
      await page.getByRole("button", { name: /^web ?, application/ }).click();
      await expect(
        page.getByTestId("applications-0").getByLabel("Name", { exact: true }),
      ).toBeVisible();
      await page.getByRole("switch", { name: "Back up databases to S3" }).scrollIntoViewIfNeeded();
      if (isMobile) await page.getByTestId("view-form").scrollIntoViewIfNeeded();
      await expectNoSeriousViolations(page);
    });

    test("the help dialog", async ({ page, isMobile }) => {
      test.skip(isMobile, "The mobile layout has no shortcut button.");
      await open(page);
      await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
      await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
      await expectNoSeriousViolations(page);
    });

    test("the mobile Files view", async ({ page, isMobile }) => {
      test.skip(!isMobile, "Only the mobile layout has a Files view.");
      await open(page, FULL_STACK);
      await page.getByTestId("view-preview").click();
      await expect(page.getByTestId("code-region")).toBeVisible();
      await expectNoSeriousViolations(page);
    });
  });
}

test("each form control has an accessible name", async ({ page, isMobile }) => {
  test.skip(isMobile, "The same markup shows on mobile.");
  await open(page, FULL_STACK);
  const closed = page.locator("button[aria-expanded='false'][id$='-toggle']");
  while ((await closed.count()) > 0) await closed.first().click();
  await expect(page.locator("fieldset[hidden]")).toHaveCount(0);

  const snapshot = await page.locator("body").ariaSnapshot();
  const roles = "textbox|switch|combobox|button|checkbox|spinbutton|tab|radio|link|slider";
  const unnamed = snapshot
    .split("\n")
    .filter((line) => new RegExp(`^\\s*- (${roles})(\\s\\[[^\\]]*\\])*:?$`).test(line));
  expect(unnamed, "controls without a name").toEqual([]);
  expect(snapshot).toContain('- textbox "Project name"');
});
