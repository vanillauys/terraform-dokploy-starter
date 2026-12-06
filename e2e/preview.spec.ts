import { DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";

import { codeRegion, expect, expectPreview, open, test } from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;

function lineCount(content: string): number {
  return content.replace(/\n$/, "").split("\n").length;
}

test.describe("preview", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("each file tab shows the text that generate() gives", async ({ page }) => {
    await open(page, FULL_STACK);
    for (const file of generate(FULL_STACK)) {
      await page.getByRole("tab", { name: file.path, exact: true }).click();
      await expectPreview(page, file);
    }
  });

  test("the default config shows the same text in each tab", async ({ page }) => {
    await open(page);
    for (const file of generate(DEFAULT_CONFIG)) {
      await page.getByRole("tab", { name: file.path, exact: true }).click();
      await expectPreview(page, file);
    }
  });

  test("the code gets syntax colors", async ({ page }) => {
    await open(page);
    await expect(codeRegion(page).locator("pre")).toHaveAttribute("data-highlighted", "true");
  });

  test("the line count of each file is correct", async ({ page }) => {
    await open(page, FULL_STACK);
    for (const file of generate(FULL_STACK)) {
      await page.getByRole("tab", { name: file.path, exact: true }).click();
      const lines = lineCount(file.content);
      await expect(page.getByTestId("file-stats")).toContainText(
        `${file.path} · ${lines} ${lines === 1 ? "line" : "lines"} · `,
      );
      await expect(codeRegion(page).locator(".line")).toHaveCount(lines);
    }
  });

  test("copy puts the file text in the clipboard", async ({ page }) => {
    await open(page, FULL_STACK);
    for (const path of ["project.tf", "services.tf", "README.md"]) {
      const file = generate(FULL_STACK).find((f) => f.path === path);
      if (!file) throw new Error(`No ${path}`);
      await page.getByRole("tab", { name: path, exact: true }).click();
      await page.getByRole("button", { name: `Copy ${path}`, exact: true }).click();
      await expect(page.getByTestId("announcer")).toHaveText(`Copied ${path} to the clipboard.`);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(file.content);
    }
  });

  test("the copy button shows Copied for 2 seconds", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Copy project.tf", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Copied project.tf", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy project.tf", exact: true })).toBeVisible({
      timeout: 4000,
    });
  });

  test("a blocked clipboard selects the text and says so", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () =>
        Promise.reject(new DOMException("No", "NotAllowedError"));
    });
    await open(page);
    await page.getByRole("button", { name: "Copy project.tf", exact: true }).click();
    await expect(page.getByTestId("copy-file")).toContainText("Select and copy");
    await expect(page.getByRole("alert").filter({ hasText: "clipboard is blocked" })).toBeVisible();
    const selected = await page.evaluate(() => window.getSelection()?.toString() ?? "");
    const main = generate(DEFAULT_CONFIG).find((f) => f.path === "project.tf");
    expect(selected.trim()).toBe(main?.content.trim());
  });

  test("an edit marks the changed lines", async ({ page }) => {
    await open(page);
    await page.getByLabel("Description", { exact: true }).fill("Edited by the test");
    await expect(codeRegion(page).locator(".line-changed")).toHaveCount(1);
    await expect(codeRegion(page).locator(".line-changed")).toContainText("Edited by the test");
  });
});
