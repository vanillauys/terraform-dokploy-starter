import type { Page } from "@playwright/test";

import { PRESETS } from "@/lib/presets";
import { summarize } from "@/lib/summary";
import { decodeConfig } from "@/lib/url-state";

import {
  expect,
  expectPreview,
  fileOf,
  listedFiles,
  open,
  searchOf,
  test,
  generate,
} from "./fixtures";

function dialog(page: Page) {
  return page.getByRole("dialog", { name: "Start from a preset" });
}

function presetButton(page: Page, title: string) {
  return dialog(page)
    .getByRole("button")
    .filter({ has: page.getByText(title, { exact: true }) });
}

/** Opens the preset dialog if it is closed. */
async function openDialog(page: Page): Promise<void> {
  if (await dialog(page).isVisible()) return;
  await page.getByTestId("preset-open").click();
  await expect(dialog(page)).toBeVisible();
}

async function choose(page: Page, title: string): Promise<void> {
  await openDialog(page);
  await presetButton(page, title).click();
  await expect(dialog(page)).toHaveCount(0);
}

function stat(page: Page, id: string) {
  return page.getByTestId(`summary-${id}`).locator("dd");
}

test.describe("presets", () => {
  test("the dialog shows the 10 presets and none is active", async ({ page }) => {
    await open(page);
    await openDialog(page);
    const buttons = dialog(page).getByRole("list", { name: "Presets" }).getByRole("button");
    await expect(buttons).toHaveCount(PRESETS.length);
    expect(PRESETS).toHaveLength(10);
    for (const button of await buttons.all()) {
      await expect(button).toHaveAttribute("aria-pressed", "false");
    }
  });

  for (const preset of PRESETS) {
    test(`the preset ${preset.id} loads with its summary and files`, async ({ page }) => {
      await open(page);
      const files = generate(preset.config);
      const summary = summarize(files);
      await choose(page, preset.title);
      await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${preset.title}`);

      await expect(stat(page, "resources")).toHaveText(String(summary.resources));
      await expect(stat(page, "variables")).toHaveText(String(summary.variables));
      await expect(stat(page, "secrets")).toHaveText(String(summary.secrets));
      await expectPreview(page, fileOf(preset.config, "project.tf"));
      expect(await listedFiles(page)).toEqual(files.map((f) => f.path));

      await openDialog(page);
      await expect(presetButton(page, preset.title)).toHaveAttribute("aria-pressed", "true");
      await expect(presetButton(page, preset.title)).toContainText("Active");
      await expect(dialog(page).getByRole("button", { pressed: true })).toHaveCount(1);
      await expect.poll(() => decodeConfig(searchOf(page))).toEqual(preset.config);
      await expect(page.getByTestId("announcer")).toHaveText(`Loaded the preset ${preset.title}.`);
    });
  }

  test("back and forward restore the previous preset", async ({ page }) => {
    await open(page);
    const [first, second] = [PRESETS[1], PRESETS.find((p) => p.id === "full-stack")];
    if (!first || !second) throw new Error("The presets changed.");
    await choose(page, first.title);
    await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${first.title}`);
    await choose(page, second.title);
    await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${second.title}`);

    await page.goBack();
    await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${first.title}`);
    await expectPreview(page, fileOf(first.config, "project.tf"));
    await openDialog(page);
    await expect(presetButton(page, first.title)).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");

    await page.goBack();
    await expect(page.getByTestId("preset-status")).toHaveText("Custom config");
    expect(searchOf(page)).toBeUndefined();

    await page.goForward();
    await page.goForward();
    await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${second.title}`);
    await expect(page.getByLabel("Project name", { exact: true })).toHaveValue("full-stack");
  });

  test("an edit after a preset gives a custom config", async ({ page }) => {
    await open(page);
    await choose(page, "Notifications");
    await expect(page.getByTestId("preset-status")).toHaveText("Preset: Notifications");
    await page.getByTestId("tile-project").click();
    await page.getByLabel("Description", { exact: true }).fill("Changed");
    await expect(page.getByTestId("preset-status")).toHaveText("Custom config");
    await openDialog(page);
    await expect(dialog(page).getByRole("button", { pressed: true })).toHaveCount(0);
  });
});
