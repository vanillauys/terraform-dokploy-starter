import { DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";
import { UI_STATE_KEY } from "@/lib/ui-state";

import {
  codeRegion,
  expect,
  expectPreview,
  fileOf,
  listedFiles,
  open,
  openFile,
  openPart,
  panel,
  type Part,
  test,
  tile,
  generate,
} from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
const PARTS: Part[] = ["project", "services", "databases", "backups", "notifications", "resources"];

test.describe("builder tiles", () => {
  test("a click on a tile opens its panel, and only one panel shows", async ({ page }) => {
    await open(page);
    await expect(page.getByRole("tablist", { name: "Parts of the build" })).toBeVisible();
    await expect(page.getByRole("tab")).toHaveCount(PARTS.length);
    for (const part of PARTS) {
      await openPart(page, part);
      await expect(page.getByRole("tabpanel")).toHaveCount(1);
      await expect(page.getByRole("tab", { selected: true })).toHaveCount(1);
      for (const other of PARTS.filter((p) => p !== part)) {
        await expect(panel(page, other)).toBeHidden();
      }
    }
  });

  test("the tiles work with the arrow keys, Home, and End", async ({ page }) => {
    await open(page);
    await tile(page, "project").focus();
    await page.keyboard.press("ArrowRight");
    await expect(tile(page, "services")).toBeFocused();
    await expect(tile(page, "services")).toHaveAttribute("aria-selected", "true");
    await expect(panel(page, "services")).toBeVisible();
    await page.keyboard.press("End");
    await expect(tile(page, "resources")).toBeFocused();
    await expect(panel(page, "resources")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(tile(page, "project")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(tile(page, "resources")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tile(page, "project")).toBeFocused();
    await expect(panel(page, "project")).toBeVisible();
    await expect(tile(page, "project")).toHaveAttribute("aria-controls", /.+/);
  });

  test("each tile shows the count and the status of its part", async ({ page }) => {
    await open(page);
    await expect(tile(page, "project")).toHaveAccessibleName("Project production and dev");
    await expect(tile(page, "services")).toHaveAccessibleName("Services None yet");
    await expect(tile(page, "databases")).toHaveAccessibleName("Databases None yet");
    await expect(tile(page, "backups")).toHaveAccessibleName("Backups Off");
    await expect(tile(page, "notifications")).toHaveAccessibleName("Notifications None yet");
    await expect(tile(page, "resources")).toHaveAccessibleName("Resources Any resource");
    await expect(tile(page, "project").locator("[data-mark]")).toHaveAttribute(
      "data-mark",
      "filled",
    );
    await expect(tile(page, "databases").locator("[data-mark]")).toHaveAttribute(
      "data-mark",
      "empty",
    );

    await open(page, FULL_STACK);
    await expect(tile(page, "services")).toHaveAccessibleName("Services 4 apps, 2 composes");
    await expect(tile(page, "databases")).toHaveAccessibleName("Databases 6 databases");
    await expect(tile(page, "backups")).toHaveAccessibleName("Backups On, 5 databases");
    await expect(tile(page, "notifications")).toHaveAccessibleName("Notifications 3 channels");
    for (const part of PARTS.filter((p) => p !== "resources")) {
      await expect(tile(page, part).locator("[data-mark]")).toHaveAttribute("data-mark", "filled");
    }
  });

  test("a tile marks a part with an invalid field", async ({ page }) => {
    await open(page);
    await openPart(page, "databases");
    await page.getByRole("button", { name: "Add a PostgreSQL database" }).click();
    const name = page.locator("#databases-0-name");
    await name.fill("-bad!");
    await name.blur();
    await expect(tile(page, "databases")).toHaveAttribute("data-invalid", "true");
    await expect(tile(page, "databases")).toHaveAccessibleName(
      /^Databases 1 database, Check a field$/,
    );
    await openPart(page, "project");
    await expect(tile(page, "databases")).toHaveAttribute("data-invalid", "true");
    await expect(tile(page, "project")).not.toHaveAttribute("data-invalid");

    await openPart(page, "databases");
    await name.fill("good");
    await expect(tile(page, "databases")).not.toHaveAttribute("data-invalid");
  });

  test("the Services panel holds applications and compose services", async ({ page }) => {
    await open(page);
    await openPart(page, "services");
    await page.getByTestId("applications-add-docker").click();
    await expect(page.locator("#applications-0-name")).toBeFocused();
    await page.getByTestId("services-add").click();
    await page.getByTestId("services-add-compose-raw").click();
    await expect(page.locator("#composes-0-name")).toBeVisible();
    await page.getByTestId("services-add").click();
    await page.getByTestId("services-add-application-github").click();

    const services = panel(page, "services");
    await expect(
      services.getByRole("list", { name: "Applications" }).getByRole("listitem"),
    ).toHaveCount(2);
    await expect(
      services.getByRole("list", { name: "Compose services" }).getByRole("listitem"),
    ).toHaveCount(1);
    await expect(tile(page, "services")).toHaveAccessibleName("Services 2 apps, 1 compose");
    await expect(codeRegion(page)).toHaveAttribute("aria-label", "Contents of services.tf");
    const text = await codeRegion(page).innerText();
    expect(text.indexOf('resource "dokploy_application" "web"')).toBeLessThan(
      text.indexOf('resource "dokploy_compose"'),
    );
  });
});

test.describe("main area and side column", () => {
  test("the UI and Code switch changes the main area", async ({ page }) => {
    await open(page, FULL_STACK);
    const code = page.getByTestId("mode-code");
    await code.click();
    await expect(code).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("code-view")).toBeVisible();
    await expect(page.locator("#configure")).toBeHidden();
    await expect(page.getByTestId("file-list")).toBeVisible();
    await expectPreview(page, fileOf(FULL_STACK, "project.tf"));

    await page.getByTestId("mode-ui").click();
    await expect(page.locator("#configure")).toBeVisible();
    await expect(page.getByTestId("code-view")).toHaveCount(0);
    await expect(page.getByTestId("preview")).toBeVisible();
  });

  test("a file in the Files list opens Code, and a tile opens UI", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.getByTestId("side-files").click();
    await expect(page.getByTestId("preview")).toHaveCount(0);
    await page.getByTestId("file-tab-databases.tf").click();
    await expect(page.getByTestId("mode-code")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("file-tab-databases.tf")).toHaveAttribute("aria-current", "true");
    await expectPreview(page, fileOf(FULL_STACK, "databases.tf"));

    await tile(page, "notifications").click();
    await expect(page.getByTestId("mode-ui")).toHaveAttribute("aria-pressed", "true");
    await expect(panel(page, "notifications")).toBeVisible();
  });

  test("the Files list marks the files that the last edit changed", async ({ page }) => {
    await open(page);
    await page.getByTestId("side-files").click();
    await expect(page.locator("[data-changed]")).toHaveCount(0);
    await page.getByLabel("Project name", { exact: true }).fill("marked");
    await expect(page.getByTestId("file-tab-project.tf")).toHaveAttribute("data-changed", "true");
    await expect(page.getByTestId("file-tab-project.tf")).toHaveAccessibleName(
      /^project\.tf \d+ lines, changed by the last edit$/,
    );
    await expect(page.getByTestId("file-tab-versions.tf")).not.toHaveAttribute("data-changed");
    expect(await listedFiles(page)).toEqual(generate(DEFAULT_CONFIG).map((f) => f.path));
  });

  test("Preview in Code mode goes back to the builder with the preview", async ({ page }) => {
    await open(page);
    await page.getByTestId("mode-code").click();
    await expect(page.getByTestId("side-files")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("side-preview").click();
    await expect(page.getByTestId("mode-ui")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("preview")).toBeVisible();
  });

  test("the preview follows the open part until the user picks a file", async ({ page }) => {
    await open(page, FULL_STACK);
    for (const [part, path] of [
      ["services", "services.tf"],
      ["databases", "databases.tf"],
      ["backups", "backups.tf"],
      ["notifications", "notifications.tf"],
      ["project", "project.tf"],
    ] as const) {
      await openPart(page, part);
      await expectPreview(page, fileOf(FULL_STACK, path));
    }

    await page.getByTestId("preview-file").click();
    await page.getByRole("option", { name: "variables.tf" }).click();
    await expectPreview(page, fileOf(FULL_STACK, "variables.tf"));
    await page.getByLabel("Description", { exact: true }).fill("Still variables");
    await expect(codeRegion(page)).toHaveAttribute("aria-label", "Contents of variables.tf");

    await openPart(page, "databases");
    await expect(codeRegion(page)).toHaveAttribute("aria-label", "Contents of databases.tf");
  });

  test("a part without a file keeps the current file", async ({ page }) => {
    await open(page);
    await openPart(page, "notifications");
    await expect(codeRegion(page)).toHaveAttribute("aria-label", "Contents of project.tf");
    await page.getByRole("button", { name: "Add a Slack notification" }).click();
    await expect(codeRegion(page)).toHaveAttribute("aria-label", "Contents of notifications.tf");
  });

  test("the resize handle works with the keyboard and keeps its width", async ({ page }) => {
    await open(page);
    const handle = page.getByRole("separator", { name: "Resize the preview" });
    const column = page.getByRole("complementary", { name: "Files and actions" });
    const before = Number(await handle.getAttribute("aria-valuenow"));
    const width = (await column.boundingBox())?.width ?? 0;
    await handle.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(handle).toHaveAttribute("aria-valuenow", String(before + 32));
    await expect.poll(async () => (await column.boundingBox())?.width ?? 0).toBeGreaterThan(width);
    await page.keyboard.press("Home");
    await expect(handle).toHaveAttribute("aria-valuenow", "360");
    await expect.poll(async () => (await column.boundingBox())?.width ?? 0).toBe(360);
    await page.keyboard.press("ArrowLeft");
    await expect(handle).toHaveAttribute("aria-valuenow", "392");

    await page.reload();
    await expect(page.getByRole("separator", { name: "Resize the preview" })).toHaveAttribute(
      "aria-valuenow",
      "392",
    );
    await expect.poll(async () => (await column.boundingBox())?.width ?? 0).toBe(392);
  });

  test("the resize handle works with a pointer", async ({ page }) => {
    await open(page);
    const handle = page.getByTestId("side-resize");
    const box = await handle.boundingBox();
    if (!box) throw new Error("No resize handle");
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 100, y, { steps: 5 });
    await page.mouse.up();
    await expect(handle).toHaveAttribute("aria-valuenow", "660");
  });

  test("the layout state stays after a reload, and the URL does not hold it", async ({ page }) => {
    await open(page, FULL_STACK);
    await openPart(page, "databases");
    await openFile(page, "backups.tf");
    await page.reload();
    await expect(tile(page, "databases")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("mode-code")).toHaveAttribute("aria-pressed", "true");
    await expectPreview(page, fileOf(FULL_STACK, "backups.tf"));
    expect([...new URL(page.url()).searchParams.keys()]).toEqual(["c"]);
  });

  test("a damaged layout state gives the default layout", async ({ page }) => {
    await page.addInitScript(
      (key) => localStorage.setItem(key, '{"mode":"x","width":-4'),
      UI_STATE_KEY,
    );
    await open(page);
    await expect(tile(page, "project")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("mode-ui")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("preview")).toBeVisible();
  });
});

test.describe("first state", () => {
  test("a config with only a project invites the next part", async ({ page }) => {
    await open(page);
    const welcome = page.getByRole("region", {
      name: "Your build has a project. Add the next part.",
    });
    await expect(welcome).toBeVisible();
    await welcome.getByRole("button", { name: "Databases" }).click();
    await expect(panel(page, "databases")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add a PostgreSQL database" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(welcome).toHaveCount(0);
  });

  test("the first state opens the preset dialog", async ({ page }) => {
    await open(page);
    await page.getByTestId("welcome-presets").click();
    await expect(page.getByRole("dialog", { name: "Start from a preset" })).toBeVisible();
  });
});

test.describe("preset dialog", () => {
  test("P opens the dialog on the active preset, and Escape closes it", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.keyboard.press("p");
    const dialog = page.getByRole("dialog", { name: "Start from a preset" });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("preset-full-stack")).toBeFocused();
    await expect(page.getByTestId("preset-full-stack")).toHaveAttribute("aria-pressed", "true");
    await expect(dialog).toContainText("Now: Full stack.");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("the button names the preset or a custom config", async ({ page }) => {
    await open(page);
    const button = page.getByTestId("preset-open");
    await expect(button).toHaveAccessibleName("Start from a preset. Custom config");
    await button.click();
    await page.getByTestId("preset-compose").click();
    await expect(button).toHaveAccessibleName("Start from a preset. Preset: Compose stacks");
    await expect(button).toBeFocused();
  });
});
