import type { Page } from "@playwright/test";

import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { summarize } from "@/lib/summary";
import { decodeConfig } from "@/lib/url-state";

import { expect, expectPreview, fileOf, open, searchOf, test } from "./fixtures";

function presetButton(page: Page, title: string) {
  return page
    .getByRole("region", { name: "Start from a preset" })
    .getByRole("button")
    .filter({ has: page.getByText(title, { exact: true }) });
}

function stat(page: Page, id: string) {
  return page.getByTestId(`summary-${id}`).locator("dd");
}

test.describe("presets", () => {
  test("the gallery shows the 8 presets and none is active", async ({ page }) => {
    await open(page);
    const buttons = page.getByRole("region", { name: "Start from a preset" }).getByRole("button");
    await expect(buttons).toHaveCount(PRESETS.length);
    expect(PRESETS).toHaveLength(8);
    for (const button of await buttons.all()) {
      await expect(button).toHaveAttribute("aria-pressed", "false");
    }
  });

  for (const preset of PRESETS) {
    test(`the preset ${preset.id} loads with its summary and files`, async ({ page }) => {
      await open(page);
      const files = generate(preset.config);
      const summary = summarize(files);
      await presetButton(page, preset.title).click();

      await expect(presetButton(page, preset.title)).toHaveAttribute("aria-pressed", "true");
      await expect(presetButton(page, preset.title)).toContainText("Active");
      await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${preset.title}`);
      await expect(
        page.getByRole("region", { name: "Start from a preset" }).getByRole("button", {
          pressed: true,
        }),
      ).toHaveCount(1);

      await expect(stat(page, "resources")).toHaveText(new RegExp(`^${summary.resources}[a-z]`));
      await expect(stat(page, "variables")).toHaveText(new RegExp(`^${summary.variables}[a-z]`));
      await expect(stat(page, "secrets")).toHaveText(new RegExp(`^${summary.secrets}[a-z]`));
      await expect(page.getByRole("tablist", { name: "Files" }).getByRole("tab")).toHaveText(
        files.map((f) => f.path),
      );
      await expectPreview(page, fileOf(preset.config, "project.tf"));
      await expect.poll(() => decodeConfig(searchOf(page))).toEqual(preset.config);
      await expect(page.getByTestId("announcer")).toHaveText(`Loaded the preset ${preset.title}.`);
    });
  }

  test("back and forward restore the previous preset", async ({ page }) => {
    await open(page);
    const [first, second] = [PRESETS[1], PRESETS[7]];
    if (!first || !second) throw new Error("The presets changed.");
    await presetButton(page, first.title).click();
    await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${first.title}`);
    await presetButton(page, second.title).click();
    await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${second.title}`);

    await page.goBack();
    await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${first.title}`);
    await expect(presetButton(page, first.title)).toHaveAttribute("aria-pressed", "true");
    await expectPreview(page, fileOf(first.config, "project.tf"));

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
    await presetButton(page, "Notifications").click();
    await expect(page.getByTestId("preset-status")).toHaveText("Preset: Notifications");
    await page.getByLabel("Description", { exact: true }).fill("Changed");
    await expect(page.getByTestId("preset-status")).toHaveText("Custom config");
    await expect(
      page.getByRole("region", { name: "Start from a preset" }).getByRole("button", {
        pressed: true,
      }),
    ).toHaveCount(0);
  });
});
