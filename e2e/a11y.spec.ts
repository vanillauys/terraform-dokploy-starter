import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";

import { type Part, expect, open, openPart, test } from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
const APP_EXTRAS = PRESETS.find((p) => p.id === "app-extras")?.config ?? DEFAULT_CONFIG;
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

    test("the full-stack preset with a list item open", async ({ page }) => {
      await open(page, FULL_STACK);
      await openPart(page, "services");
      await page.getByRole("button", { name: /^web, application/ }).click();
      await expect(
        page.getByTestId("applications-0").getByLabel("Name", { exact: true }),
      ).toBeVisible();
      await expectNoSeriousViolations(page);
    });

    for (const part of ["databases", "backups", "notifications"] satisfies Part[]) {
      test(`the full-stack preset with the ${part} part open`, async ({ page }) => {
        await open(page, FULL_STACK);
        await openPart(page, part);
        await expectNoSeriousViolations(page);
      });
    }

    test("the Code mode and the Files list", async ({ page, isMobile }) => {
      test.skip(isMobile, "The mobile layout has no Code mode.");
      await open(page, FULL_STACK);
      await page.getByTestId("mode-code").click();
      await expect(page.getByTestId("code-view")).toBeVisible();
      await expectNoSeriousViolations(page);
    });

    test("the Resources part with a resource card open", async ({ page }) => {
      await open(page, APP_EXTRAS);
      await openPart(page, "resources");
      await page.locator("#resources-0-toggle").click();
      await expect(page.locator("#resources-0-name")).toBeVisible();
      await expect(page.getByTestId("form-skeleton")).toHaveCount(0);
      await expectNoSeriousViolations(page);
    });

    test("the resource picker", async ({ page }) => {
      await open(page);
      await openPart(page, "resources");
      await page.getByTestId("resources-add").click();
      await expect(page.getByRole("dialog", { name: "Add a resource" })).toBeVisible();
      await expectNoSeriousViolations(page);
    });

    test("More settings of an application", async ({ page }) => {
      await open(page, APP_EXTRAS);
      await openPart(page, "services");
      await page.getByTestId("applications-0-extra-toggle").click();
      await expect(page.locator("#applications-0-extra-memory_limit")).toBeVisible();
      await expectNoSeriousViolations(page);
    });

    test("the preset dialog", async ({ page }) => {
      await open(page, FULL_STACK);
      await page.getByTestId("preset-open").click();
      await expect(page.getByRole("dialog", { name: "Start from a preset" })).toBeVisible();
      await expectNoSeriousViolations(page);
    });

    test("the help dialog", async ({ page, isMobile }) => {
      test.skip(isMobile, "The mobile layout has no shortcut button.");
      await open(page);
      await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
      await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
      await expectNoSeriousViolations(page);
    });

    test("the mobile Files sheet", async ({ page, isMobile }) => {
      test.skip(!isMobile, "Only the mobile layout has a Files sheet.");
      await open(page, FULL_STACK);
      await page.getByTestId("open-files").click();
      await expect(page.getByTestId("file-list")).toBeVisible();
      await expectNoSeriousViolations(page);
      await page.getByTestId("file-tab-services.tf").click();
      await expect(page.getByTestId("code-region")).toBeVisible();
      await expectNoSeriousViolations(page);
    });
  });
}

test("each form control has an accessible name", async ({ page, isMobile }) => {
  test.skip(isMobile, "The same markup shows on mobile.");
  await open(page, FULL_STACK);
  const unnamed: string[] = [];
  let snapshot = "";
  for (const part of [
    "project",
    "services",
    "databases",
    "backups",
    "notifications",
    "resources",
  ] as const) {
    await openPart(page, part);
    const closed = page
      .getByTestId(`panel-${part}`)
      .locator("button[aria-expanded='false'][id$='-toggle']");
    while ((await closed.count()) > 0) await closed.first().click();
    await expect(page.getByTestId(`panel-${part}`).locator("fieldset[hidden]")).toHaveCount(0);
    const text = await page.locator("body").ariaSnapshot();
    if (part === "project") snapshot = text;
    unnamed.push(...unnamedIn(text));
  }
  expect([...new Set(unnamed)], "controls without a name").toEqual([]);
  expect(snapshot).toContain('- textbox "Project name"');
});

function unnamedIn(snapshot: string): string[] {
  const roles = "textbox|switch|combobox|button|checkbox|spinbutton|tab|radio|link|slider";
  return snapshot
    .split("\n")
    .filter((line) => new RegExp(`^\\s*- (${roles})(\\s\\[[^\\]]*\\])*:?$`).test(line));
}
