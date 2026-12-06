import type { Page } from "@playwright/test";

import {
  Application,
  Compose,
  Config,
  Database,
  DEFAULT_CONFIG,
  DiscordNotification,
  GitHubSource,
  type Notification,
  RawSource,
} from "@/lib/config";
import { PRESETS } from "@/lib/presets";
import { decodeConfig } from "@/lib/url-state";

import {
  codeRegion,
  expect,
  expectPreview,
  fileOf,
  open,
  openPart,
  type Part,
  searchOf,
  test,
  tile,
} from "./fixtures";

const FULL_STACK = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;

/** Waits until the URL holds this config. */
async function expectConfig(page: Page, config: Config): Promise<void> {
  await expect.poll(() => decodeConfig(searchOf(page))).toEqual(config);
}

function field(page: Page, label: string) {
  return page.getByLabel(label, { exact: true });
}

interface ListCase {
  kind: string;
  list: string;
  part: Part;
  file: string;
  /** The button that gets the focus when the list is empty again. */
  emptyFocus: string;
  item: Application | Compose | Database | Notification;
  key: "applications" | "composes" | "databases" | "notifications";
}

const LISTS: ListCase[] = [
  {
    kind: "application",
    list: "Applications",
    part: "services",
    file: "services.tf",
    emptyFocus: "applications-add-github",
    item: {
      ...Application.parse({}),
      name: "web",
      source: GitHubSource.parse({ type: "github", owner: "my-org", repository: "my-app" }),
    },
    key: "applications",
  },
  {
    kind: "compose service",
    list: "Compose services",
    part: "services",
    file: "services.tf",
    emptyFocus: "composes-add-raw",
    item: { ...Compose.parse({}), source: RawSource.parse({ type: "raw" }) },
    key: "composes",
  },
  {
    kind: "database",
    list: "Databases",
    part: "databases",
    file: "databases.tf",
    emptyFocus: "databases-add-postgres",
    item: { ...Database.parse({}), engine: "postgres", name: "postgres" },
    key: "databases",
  },
  {
    kind: "notification",
    list: "Notifications",
    part: "notifications",
    file: "notifications.tf",
    emptyFocus: "notifications-add-discord",
    item: DiscordNotification.parse({ type: "discord" }),
    key: "notifications",
  },
];

function withItems(key: ListCase["key"], items: ListCase["item"][]): Config {
  return Config.parse({ ...DEFAULT_CONFIG, [key]: items });
}

test.describe("form", () => {
  test("the project name shows in project.tf", async ({ page }) => {
    await open(page);
    await field(page, "Project name").fill("acme-prod");
    const config = { ...DEFAULT_CONFIG, project: { ...DEFAULT_CONFIG.project, name: "acme-prod" } };
    await expectPreview(page, fileOf(config, "project.tf"));
    await expect(page.getByTestId("code-region")).toContainText('name        = "acme-prod"');
    await expectConfig(page, config);
  });

  test("an invalid value keeps its text, shows an error, and keeps the last valid files", async ({
    page,
  }) => {
    await open(page);
    const name = field(page, "Project name");
    await name.fill("acme");
    const valid = { ...DEFAULT_CONFIG, project: { ...DEFAULT_CONFIG.project, name: "acme" } };
    await expectPreview(page, fileOf(valid, "project.tf"));

    await name.fill("-acme!");
    await name.blur();
    await expect(name).toHaveValue("-acme!");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#project-name-error")).toHaveText(/Use letters, digits/);
    await expect(name).toHaveAccessibleDescription(/Use letters, digits/);
    await expect(tile(page, "project")).toHaveAttribute("data-invalid", "true");
    await expectPreview(page, fileOf(valid, "project.tf"));
    await expectConfig(page, valid);

    await name.fill("acme-2");
    await expect(name).not.toHaveAttribute("aria-invalid");
    await expect(page.locator("#project-name-error")).toHaveCount(0);
    await expect(tile(page, "project")).not.toHaveAttribute("data-invalid");
  });

  for (const c of LISTS) {
    test(`add, duplicate, move, and remove a ${c.kind}`, async ({ page }) => {
      await open(page);
      await openPart(page, c.part);
      const list = page.getByRole("list", { name: c.list, exact: true });
      const name = c.item.name;
      const copy = `${name}-copy`;

      await page.getByTestId(c.emptyFocus).click();
      await expect(list.getByRole("listitem")).toHaveCount(1);
      await expect(page.locator(`#${c.key}-0-name`)).toBeFocused();
      await expect(page.locator(`#${c.key}-0-name`)).toHaveValue(name);
      await expectConfig(page, withItems(c.key, [c.item]));

      await page.getByRole("button", { name: `Duplicate ${c.kind} ${name}` }).click();
      await expect(list.getByRole("listitem")).toHaveCount(2);
      await expect(page.locator(`#${c.key}-1-toggle`)).toBeFocused();
      const copied = { ...c.item, name: copy };
      await expectConfig(page, withItems(c.key, [c.item, copied]));

      await page.getByRole("button", { name: `Move ${c.kind} ${name} down`, exact: true }).click();
      await expect(list.getByRole("listitem").first()).toContainText(copy);
      await expect(page.locator(`#${c.key}-1-toggle`)).toBeFocused();
      await expectConfig(page, withItems(c.key, [copied, c.item]));
      await expectPreview(page, fileOf(withItems(c.key, [copied, c.item]), c.file));

      await page.getByRole("button", { name: `Move ${c.kind} ${name} up`, exact: true }).click();
      await expectConfig(page, withItems(c.key, [c.item, copied]));

      await page.getByRole("button", { name: `Remove ${c.kind} ${name}`, exact: true }).click();
      await expect(list.getByRole("listitem")).toHaveCount(1);
      await expect(page.locator(`#${c.key}-0-toggle`)).toBeFocused();
      await expectConfig(page, withItems(c.key, [copied]));

      await page.getByRole("button", { name: `Remove ${c.kind} ${copy}`, exact: true }).click();
      await expect(list).toHaveCount(0);
      await expect(page.getByTestId(c.emptyFocus)).toBeFocused();
      // The part has no file now, so the preview goes back to the file before the part opened.
      await expect(codeRegion(page)).toHaveAttribute("aria-label", "Contents of project.tf");
      await expect.poll(() => searchOf(page)).toBeUndefined();
    });
  }

  test("the source type shows only the fields of that type", async ({ page }) => {
    await open(page);
    await openPart(page, "services");
    await page.getByTestId("applications-add-github").click();
    const source = page.getByRole("group", { name: "Source", exact: true });
    const gitFields = ["Owner", "Repository", "Branch", "Build type"];

    await expect(source.getByRole("button", { name: "GitHub", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    for (const label of gitFields) await expect(field(page, label)).toBeVisible();
    await expect(field(page, "Image")).toHaveCount(0);
    await expect(field(page, "GitLab project ID")).toHaveCount(0);
    // The Git provider settings are in the Project panel.
    await openPart(page, "project");
    await expect(field(page, "GitHub App name in Dokploy")).toBeVisible();

    await openPart(page, "services");
    await source.getByRole("button", { name: "GitLab", exact: true }).click();
    await expect(field(page, "Owner or group")).toBeVisible();
    await expect(field(page, "GitLab project ID")).toBeVisible();
    await expect(field(page, "Path with namespace")).toBeVisible();
    await expect(field(page, "Image")).toHaveCount(0);
    await openPart(page, "project");
    await expect(field(page, "GitHub App name in Dokploy")).toHaveCount(0);
    await expect(field(page, "GitLab URL")).toBeVisible();

    await openPart(page, "services");
    await source.getByRole("button", { name: "Docker image", exact: true }).click();
    await expect(field(page, "Image")).toHaveValue("nginx:alpine");
    for (const label of [...gitFields, "Owner or group", "GitLab project ID"]) {
      await expect(field(page, label)).toHaveCount(0);
    }
    await openPart(page, "project");
    await expect(page.getByRole("heading", { name: "Git providers" })).toHaveCount(0);
  });

  test("each database engine gives its resource", async ({ page }) => {
    await open(page);
    await openPart(page, "databases");
    await page.getByRole("button", { name: "Add a PostgreSQL database" }).click();
    const engines = [
      ["MySQL", "mysql"],
      ["MariaDB", "mariadb"],
      ["MongoDB", "mongo"],
      ["Redis", "redis"],
      ["libSQL", "libsql"],
      ["PostgreSQL", "postgres"],
    ] as const;
    for (const [label, engine] of engines) {
      await page
        .getByRole("group", { name: "Engine", exact: true })
        .getByRole("button", { name: label, exact: true })
        .click();
      const config = {
        ...DEFAULT_CONFIG,
        databases: [{ ...Database.parse({}), name: "postgres", engine }],
      };
      await expectPreview(page, fileOf(config, "databases.tf"));
      await expect(page.getByTestId("code-region")).toContainText(`resource "dokploy_${engine}"`);
      await expect(field(page, "Database name")).toHaveCount(engine === "redis" ? 0 : 1);
      await expect(page.getByRole("switch", { name: "Back up to S3" })).toHaveCount(
        engine === "redis" ? 0 : 1,
      );
    }
  });

  test("backups on and off add and remove backups.tf", async ({ page }) => {
    await open(page);
    await openPart(page, "databases");
    await page.getByRole("button", { name: "Add a PostgreSQL database" }).click();
    const backup = page.getByRole("switch", { name: "Back up to S3" });
    await expect(backup).toHaveAccessibleDescription(/Turn on S3 backups in the Backups part/);
    await backup.click();
    await expect(tile(page, "backups")).toHaveAccessibleName("Backups Off");

    await openPart(page, "backups");
    const enabled = page.getByRole("switch", { name: "Back up databases to S3" });
    await enabled.click();
    await expect(enabled).toBeChecked();
    await expect(field(page, "Bucket")).toBeVisible();
    await field(page, "Bucket").fill("acme-dumps");
    const config: Config = {
      ...DEFAULT_CONFIG,
      databases: [{ ...Database.parse({}), name: "postgres", backup: true }],
      backups: { ...DEFAULT_CONFIG.backups, enabled: true, bucket: "acme-dumps" },
    };
    await expectPreview(page, fileOf(config, "backups.tf"));
    await expect(page.getByTestId("section-backups")).toContainText("1 database backs up");
    await expect(tile(page, "backups")).toHaveAccessibleName("Backups On, 1 database");

    await enabled.click();
    await expect(enabled).not.toBeChecked();
    await expect(field(page, "Bucket")).toHaveCount(0);
    // backups.tf goes away, so the preview shows the file of the part before.
    await expect(codeRegion(page)).toHaveAttribute("aria-label", "Contents of databases.tf");
    await openPart(page, "project");
    await expectPreview(
      page,
      fileOf({ ...config, backups: { ...config.backups, enabled: false } }, "project.tf"),
    );
  });

  test("the dev environment switch removes the dev environment", async ({ page }) => {
    await open(page);
    const dev = page.getByRole("switch", { name: "Add a dev environment" });
    await expect(dev).toBeChecked();
    await expect(page.getByTestId("code-region")).toContainText(
      'resource "dokploy_environment" "dev"',
    );
    await dev.click();
    await expect(dev).not.toBeChecked();
    const config = { ...DEFAULT_CONFIG, project: { ...DEFAULT_CONFIG.project, dev: false } };
    await expectPreview(page, fileOf(config, "project.tf"));
    await expect(page.getByTestId("code-region")).not.toContainText("dokploy_environment");
    await expect(page.getByTestId("section-project")).toContainText(
      "One project with a production environment.",
    );
    await expect(page.getByTestId("preset-status")).toHaveText("Preset: Empty project");
  });

  test("a dev item without a dev environment shows a note", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.getByRole("switch", { name: "Add a dev environment" }).click();
    await openPart(page, "services");
    await page.getByRole("button", { name: /^api, application/ }).click();
    await expect(page.locator("#applications-1-environment-description")).toHaveText(
      "The project has no dev environment, so the files use production.",
    );
  });

  test("reset gives the default config and undo restores the config", async ({ page }) => {
    await open(page);
    const reset = page.getByRole("button", { name: "Reset", exact: true });
    await expect(reset).toBeDisabled();
    await field(page, "Project name").fill("keep-me");
    const edited = { ...DEFAULT_CONFIG, project: { ...DEFAULT_CONFIG.project, name: "keep-me" } };
    await expectConfig(page, edited);

    await reset.click();
    await expect(field(page, "Project name")).toHaveValue("my-project");
    await expect(page.getByTestId("undo-bar")).toContainText("Config reset.");
    await expect(page.getByTestId("announcer")).toHaveText(/Reset to the default config/);
    await expect.poll(() => searchOf(page)).toBeUndefined();

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(field(page, "Project name")).toHaveValue("keep-me");
    await expectConfig(page, edited);
    await expect(page.getByTestId("undo-bar")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reset", exact: true })).toBeEnabled();
  });

  test("an edit after a reset removes the undo button", async ({ page }) => {
    await open(page, FULL_STACK);
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await field(page, "Description").fill("New");
    await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  });
});
