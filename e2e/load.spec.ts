import { DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";

import { expect, listedFiles, open, test } from "./fixtures";

test.describe("load", () => {
  test("the default page shows one h1 and the landmarks", async ({ page, isMobile }) => {
    await open(page);
    await expect(page).toHaveTitle(/Dokploy Starter/);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Settings and links" })).toBeVisible();
    await expect(page.getByRole("tablist", { name: "Parts of the build" })).toBeVisible();
    if (isMobile) {
      await expect(page.getByRole("navigation", { name: "Files and actions" })).toBeVisible();
    } else {
      await expect(page.getByRole("complementary", { name: "Files and actions" })).toBeVisible();
      await expect(page.getByRole("region", { name: "Live preview" })).toBeVisible();
    }
    await expect(page.getByTestId("preset-status")).toHaveText("Custom config");
    expect(new URL(page.url()).search).toBe("");
  });

  test("the default page lists each generated file", async ({ page, isMobile }) => {
    test.skip(isMobile, "The mobile layout lists the files in a sheet. mobile.spec.ts checks it.");
    await open(page);
    expect(await listedFiles(page)).toEqual(generate(DEFAULT_CONFIG).map((f) => f.path));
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
