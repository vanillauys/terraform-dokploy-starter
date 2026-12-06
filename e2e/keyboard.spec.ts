import type { Page } from "@playwright/test";

import { DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";

import { codeRegion, expect, open, openPart, test, tile } from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
const FILES = generate(FULL_STACK).map((f) => f.path);

/** The help dialog rows, in the order of the shortcut list in the page. */
const HELP_ROWS: [string, string][] = [
  ["Download the files as a .zip", "s"],
  ["Copy the link to this config", "l"],
  ["Copy the current file", "c"],
  ["Show the next file", "]"],
  ["Show the previous file", "["],
  // The default config has 6 files, so the keys go from 1 to 6.
  ["Show the file with that number", `1to${generate(DEFAULT_CONFIG).length}`],
  ["Open the next part", "j"],
  ["Open the previous part", "k"],
  ["Switch the main area between UI and Code", "u"],
  ["Switch the side column between Files and Preview", "v"],
  ["Start from a preset", "p"],
  ["Go to the open part", "e"],
  ["Go to the file contents", "f"],
  ["Show the keyboard shortcuts", "?"],
  ["Switch the theme", "D"],
];

/** Waits until the page shows the code of this file. */
async function expectShown(page: Page, path: string): Promise<void> {
  await expect(codeRegion(page)).toHaveAttribute("aria-label", `Contents of ${path}`);
}

/** Moves the focus to the page body, outside each field. */
async function focusBody(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

test.describe("keyboard", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("the skip link is the first stop and moves the focus to the builder", async ({ page }) => {
    await open(page);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to the builder" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main", { name: "Builder" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByTestId("preset-open")).toBeFocused();
  });

  test("the tab order reaches each control and each control shows a focus ring", async ({
    page,
  }) => {
    await open(page);
    await page.addStyleTag({
      content: "*,*::before,*::after{transition:none!important;animation:none!important}",
    });
    const expected = await page.evaluate(() => {
      const all = document.querySelectorAll<HTMLElement>(
        "a[href], button, input, select, textarea, [tabindex]",
      );
      const out: { id: number; label: string; outline: string; shadow: string }[] = [];
      for (const el of all) {
        if (el.tabIndex < 0 || el.matches(":disabled") || !el.checkVisibility()) continue;
        const id = out.length;
        el.dataset.e2eStop = String(id);
        const style = getComputedStyle(el);
        out.push({
          id,
          label: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? el.tagName,
          outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
          shadow: style.boxShadow,
        });
      }
      return out;
    });
    // The hidden panels are out of the tab order, so the default page has fewer stops.
    expect(expected.length).toBeGreaterThan(20);

    const reached = new Set<number>();
    const noRing: string[] = [];
    for (let i = 0; i < expected.length + 5; i++) {
      await page.keyboard.press("Tab");
      const focus = await page.evaluate(() => {
        const el = document.activeElement;
        if (!(el instanceof HTMLElement) || el.dataset.e2eStop === undefined) return undefined;
        const style = getComputedStyle(el);
        return {
          id: Number(el.dataset.e2eStop),
          outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
          outlineVisible:
            style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0,
          shadow: style.boxShadow,
        };
      });
      if (!focus) continue;
      reached.add(focus.id);
      const before = expected[focus.id];
      const ring = focus.outlineVisible || (before !== undefined && focus.shadow !== before.shadow);
      if (!ring && before) noRing.push(before.label);
    }
    const missed = expected.filter((e) => !reached.has(e.id)).map((e) => e.label);
    expect(missed, "controls that Tab does not reach").toEqual([]);
    expect([...new Set(noRing)], "controls without a visible focus ring").toEqual([]);
  });

  test("the help dialog lists each shortcut, and Escape closes it", async ({ page }) => {
    await open(page);
    const opener = page.getByRole("button", { name: "Keyboard shortcuts" });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(dialog).toBeVisible();
    const rows = dialog.locator("dl > div");
    await expect(rows.locator("dt")).toHaveText(HELP_ROWS.map(([label]) => label));
    await expect(rows.locator("dd")).toHaveText(HELP_ROWS.map(([, keys]) => keys));

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("the ? key opens the help dialog", async ({ page }) => {
    await open(page);
    await page.keyboard.press("?");
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("S downloads the zip", async ({ page }) => {
    await open(page);
    const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("s")]);
    expect(download.suggestedFilename()).toBe("my-project-terraform.zip");
  });

  test("L copies the link and C copies the current file", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.keyboard.press("l");
    await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());

    await page.keyboard.press("c");
    await expect(page.getByTestId("copy-file")).toContainText("Copied");
    const main = generate(FULL_STACK).find((f) => f.path === "project.tf");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(main?.content);
  });

  test("] and [ step through the files, and 1 to 9 pick a file", async ({ page }) => {
    await open(page, FULL_STACK);
    await expectShown(page, "project.tf");
    await page.keyboard.press("]");
    await expectShown(page, FILES[FILES.indexOf("project.tf") + 1] ?? "");
    await page.keyboard.press("[");
    await page.keyboard.press("[");
    await expectShown(page, FILES[FILES.indexOf("project.tf") - 1] ?? "");
    await page.keyboard.press("1");
    await page.keyboard.press("[");
    await expectShown(page, FILES.at(-1) ?? "");
    await page.keyboard.press("]");
    await expectShown(page, FILES[0] ?? "");
    for (let i = 1; i <= 9; i++) {
      await page.keyboard.press(String(i));
      await expectShown(page, FILES[i - 1] ?? "");
      await expect(page.getByTestId("file-stats")).toContainText(FILES[i - 1] ?? "");
    }
  });

  test("J and K open the next and the previous part", async ({ page }) => {
    await open(page);
    await page.keyboard.press("j");
    await expect(tile(page, "services")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("announcer")).toHaveText("Opened Services.");
    await page.keyboard.press("k");
    await page.keyboard.press("k");
    await expect(tile(page, "notifications")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("panel-notifications")).toBeVisible();
    await page.keyboard.press("j");
    await expect(tile(page, "project")).toHaveAttribute("aria-selected", "true");
  });

  test("U switches the main area, and V switches the side column", async ({ page }) => {
    await open(page);
    await page.keyboard.press("u");
    await expect(page.getByTestId("mode-code")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("code-view")).toBeVisible();
    await page.keyboard.press("u");
    await expect(page.getByTestId("mode-ui")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("preview")).toBeVisible();

    await page.keyboard.press("v");
    await expect(page.getByTestId("side-files")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("file-list")).toBeVisible();
    await page.keyboard.press("v");
    await expect(page.getByTestId("side-preview")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("preview")).toBeVisible();
  });

  test("a file key in Files mode opens the code", async ({ page }) => {
    await open(page);
    await page.keyboard.press("v");
    await expect(codeRegion(page)).toHaveCount(0);
    await page.keyboard.press("2");
    await expect(page.getByTestId("mode-code")).toHaveAttribute("aria-pressed", "true");
    await expectShown(page, generate(DEFAULT_CONFIG)[1]?.path ?? "");
  });

  test("P, E, and F move the focus", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.keyboard.press("e");
    await expect(page.getByLabel("Project name", { exact: true })).toBeFocused();
    await focusBody(page);
    await page.keyboard.press("p");
    await expect(page.getByTestId("preset-full-stack")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await focusBody(page);
    await page.keyboard.press("f");
    await expect(codeRegion(page)).toBeFocused();

    await openPart(page, "databases");
    await focusBody(page);
    await page.keyboard.press("e");
    await expect(page.locator("#databases-0-name")).toHaveCount(0);
    await expect(page.getByTestId("panel-databases").locator(":focus")).toHaveCount(1);
  });

  test("P focuses the first preset when no preset is active", async ({ page }) => {
    await open(page);
    await page.keyboard.press("p");
    await expect(page.getByTestId("preset-project")).toBeFocused();
  });

  test("D switches the theme", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Light theme" }).click();
    await expect(page.locator("html")).toHaveClass(/\blight\b/);
    await focusBody(page);
    await page.keyboard.press("d");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await page.keyboard.press("d");
    await expect(page.locator("html")).toHaveClass(/\blight\b/);
  });

  test("the shortcuts do not fire while a field has the focus", async ({ page }) => {
    await open(page, FULL_STACK);
    let downloads = 0;
    page.on("download", () => downloads++);
    const name = page.getByLabel("Project name", { exact: true });
    await name.click();
    await name.press("End");
    await page.keyboard.type("s]2?d");
    await expect(name).toHaveValue("full-stacks]2?d");
    await expectShown(page, "project.tf");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await focusBody(page);
    await page.keyboard.press("2");
    await expectShown(page, FILES[1] ?? "");
    expect(downloads).toBe(0);
  });

  test("the shortcuts do not fire while the help dialog is open", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.keyboard.press("?");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("2");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expectShown(page, "project.tf");
  });

  test("the theme group works with the arrow keys", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "System theme" }).focus();
    await page.keyboard.press("ArrowRight");
    const dark = page.getByRole("button", { name: "Dark theme" });
    await expect(dark).toBeFocused();
    await page.keyboard.press("Space");
    await expect(dark).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    const light = page.getByRole("button", { name: "Light theme" });
    await expect(light).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveClass(/\blight\b/);
  });

  test("the source choice works with the arrow keys", async ({ page }) => {
    await open(page);
    await openPart(page, "services");
    await page.getByTestId("applications-add-github").click();
    const source = page.getByRole("group", { name: "Source", exact: true });
    await source.getByRole("button", { name: "GitHub", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(source.getByRole("button", { name: "GitLab", exact: true })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(source.getByRole("button", { name: "GitLab", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByLabel("GitLab project ID", { exact: true })).toBeVisible();
  });
});
