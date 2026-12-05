import { DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";

import { download, expect, filesOf, open, test } from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;

test.describe("download", () => {
  test("the zip of the default config holds each generated file", async ({ page }) => {
    await open(page);
    const { name, files } = await download(page);
    expect(name).toBe("my-project-terraform.zip");
    expect(files).toEqual(filesOf(DEFAULT_CONFIG));
    await expect(page.getByTestId("saved-name")).toHaveText("my-project-terraform.zip");
    await expect(page.getByRole("heading", { name: "Your files are ready" })).toBeVisible();
    await expect(page.getByTestId("announcer")).toHaveText(/Saved my-project-terraform\.zip/);

    await page.getByRole("button", { name: "Close the next steps" }).click();
    await expect(page.getByTestId("saved-panel")).toHaveCount(0);
  });

  test("the zip name follows the project name", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.getByLabel("Project name", { exact: true }).fill("acme shop");
    const expected = { ...FULL_STACK, project: { ...FULL_STACK.project, name: "acme shop" } };
    await expect(page.getByTestId("code-region")).toContainText('"acme shop"');
    const { name, files } = await download(page);
    expect(name).toBe("acme shop-terraform.zip");
    expect(files).toEqual(filesOf(expected));
  });

  for (const preset of PRESETS) {
    test(`the zip of the preset ${preset.id} matches generate()`, async ({ page }) => {
      await open(page);
      await page.getByTestId(`preset-${preset.id}`).click();
      await expect(page.getByTestId("preset-status")).toHaveText(`Preset: ${preset.title}`);
      const { name, files } = await download(page);
      expect(name).toBe(`${preset.config.project.name}-terraform.zip`);
      expect(files).toEqual(filesOf(preset.config));
    });
  }
});
