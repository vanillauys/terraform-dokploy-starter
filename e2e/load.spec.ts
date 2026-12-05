import { DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";

import { expect, open, test } from "./fixtures";

test.describe("load", () => {
  test("the default page shows one h1 and the landmarks", async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle(/Dokploy Starter/);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Settings and links" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Start from a preset" })).toBeAttached();
    await expect(
      page.getByRole("region", { name: "Generated files", includeHidden: true }),
    ).toBeAttached();
    await expect(page.getByTestId("preset-status")).toHaveText("Custom config");
    expect(new URL(page.url()).search).toBe("");
  });

  test("the default page lists each generated file", async ({ page, isMobile }) => {
    test.skip(isMobile, "The mobile layout hides the files until the user opens them.");
    await open(page);
    const tabs = page.getByRole("tablist", { name: "Files" }).getByRole("tab");
    await expect(tabs).toHaveText(generate(DEFAULT_CONFIG).map((f) => f.path));
  });

  test("the field help loads from the provider schema", async ({ page, isMobile }) => {
    test.skip(isMobile, "The same code runs on mobile.");
    await open(page);
    const help = page.getByRole("button", { name: "Help: Project name" });
    await help.click();
    await expect(help).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#project-name-help")).toBeVisible();
    await expect(page.getByTestId("schema-error")).toHaveCount(0);
  });
});
