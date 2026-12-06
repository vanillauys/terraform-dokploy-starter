import { execFile, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

import type { Page } from "@playwright/test";

import { decodeConfig } from "@/lib/url-state";

import {
  choosePreset,
  download,
  expect,
  filesOf,
  open,
  openPart,
  searchOf,
  test,
} from "./fixtures";

const run = promisify(execFile);
const HAS_TERRAFORM = spawnSync("terraform", ["version"], { stdio: "ignore" }).status === 0;
const PLUGIN_CACHE = process.env.TF_PLUGIN_CACHE_DIR ?? resolve(".terraform-plugins");

/** Writes the files to a new directory, then runs terraform init, validate, and fmt there. */
async function validate(files: Map<string, string>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "dokploy-starter-e2e-"));
  try {
    await Promise.all([...files].map(([name, text]) => writeFile(join(dir, name), text)));
    await mkdir(PLUGIN_CACHE, { recursive: true });
    const env = {
      ...process.env,
      TF_IN_AUTOMATION: "1",
      CHECKPOINT_DISABLE: "1",
      TF_PLUGIN_CACHE_DIR: PLUGIN_CACHE,
    };
    const options = { cwd: dir, env };
    await run("terraform", ["init", "-backend=false", "-input=false", "-no-color"], options);
    const { stdout } = await run("terraform", ["validate", "-no-color"], options);
    expect(stdout).toContain("The configuration is valid.");
    await run("terraform", ["fmt", "-check", "-diff", "-no-color"], options);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Downloads the zip, checks it against generate() of the config in the URL, and validates it. */
async function downloadAndValidate(page: Page): Promise<void> {
  const { files } = await download(page);
  expect(files).toEqual(filesOf(decodeConfig(searchOf(page))));
  if (!HAS_TERRAFORM) {
    test.info().annotations.push({
      type: "skip",
      description: "terraform is not on the PATH, so the test did not run terraform validate.",
    });
    return;
  }
  await validate(files);
}

test.describe("Terraform proof of the UI path", () => {
  // The plugin cache of Terraform is not safe for parallel runs.
  test.describe.configure({ mode: "serial", timeout: 240_000 });

  test("the full-stack preset from the UI passes terraform validate", async ({ page }) => {
    await open(page);
    await choosePreset(page, "full-stack");
    await expect(page.getByTestId("preset-status")).toHaveText("Preset: Full stack");
    await downloadAndValidate(page);
  });

  test("a config built by hand in the UI passes terraform validate", async ({ page }) => {
    await open(page);
    await page.getByLabel("Project name", { exact: true }).fill("ui-built");
    await page.getByRole("switch", { name: "Add a dev environment" }).click();

    await openPart(page, "services");
    await page.getByTestId("applications-add-docker").click();
    const docker = page.getByTestId("applications-0");
    await docker.getByLabel("Image", { exact: true }).fill("ghcr.io/acme/api:1.2");
    await docker.getByRole("switch", { name: "Serve it on a domain" }).click();
    await docker.getByLabel("Host", { exact: true }).fill("api.acme.dev");
    await docker.getByLabel("Container port", { exact: true }).fill("8080");
    await docker.getByRole("button", { name: "Add a variable" }).click();
    await docker.getByLabel("Key 1", { exact: true }).fill("PORT");
    await docker.getByLabel("Value 1", { exact: true }).fill("8080");

    await page.getByTestId("services-add").click();
    await page.getByRole("menuitem", { name: "Application from gitlab" }).click();
    const gitlab = page.getByTestId("applications-1");
    await gitlab.getByLabel("GitLab project ID", { exact: true }).fill("42");
    await gitlab.getByLabel("Path with namespace", { exact: true }).fill("acme/web");
    await gitlab.getByLabel("Build type", { exact: true }).click();
    await page.getByRole("option", { name: "Dockerfile" }).click();
    await expect(gitlab.getByLabel("Build type", { exact: true })).toContainText("Dockerfile");

    await page.getByTestId("services-add").click();
    await page.getByTestId("services-add-compose-github").click();
    const compose = page.getByTestId("composes-0");
    await compose.getByLabel("Compose file path", { exact: true }).fill("./deploy/compose.yml");
    await compose.getByRole("switch", { name: "Serve it on a domain" }).click();
    await compose.getByLabel("Compose service", { exact: true }).fill("frontend");

    await openPart(page, "project");
    await page.getByLabel("GitLab URL", { exact: true }).fill("https://gitlab.acme.dev");

    await openPart(page, "databases");
    const databases = page.getByTestId("panel-databases");
    await databases.getByRole("button", { name: "Add a MySQL database" }).click();
    await page.getByTestId("databases-0").getByRole("switch", { name: "Back up to S3" }).click();
    await databases.getByRole("button", { name: "Add a database" }).click();
    await page
      .getByTestId("databases-1")
      .getByRole("group", { name: "Engine", exact: true })
      .getByRole("button", { name: "Redis", exact: true })
      .click();

    await openPart(page, "backups");
    await page.getByRole("switch", { name: "Back up databases to S3" }).click();
    await page.getByLabel("Bucket", { exact: true }).fill("acme-backups");
    await page.getByLabel("Schedule (cron)", { exact: true }).fill("30 2 * * 1");

    await openPart(page, "notifications");
    const notifications = page.getByTestId("panel-notifications");
    await notifications.getByRole("button", { name: "Add an Email notification" }).click();
    await page
      .getByTestId("notifications-0")
      .getByLabel("To addresses", { exact: true })
      .fill("a@acme.dev, b@acme.dev");
    await notifications.getByRole("button", { name: "Add a Slack notification" }).click();
    await page.getByTestId("notifications-1").getByLabel("Channel", { exact: true }).fill("#ops");

    await expect
      .poll(() => decodeConfig(searchOf(page)).notifications.map((n) => n.type))
      .toEqual(["email", "slack"]);
    const config = decodeConfig(searchOf(page));
    expect(config.project).toEqual({
      name: "ui-built",
      description: "Managed by Terraform",
      dev: false,
    });
    expect(config.applications.map((a) => a.source.type)).toEqual(["docker", "gitlab"]);
    expect(config.applications[0]?.env).toEqual([{ key: "PORT", value: "8080" }]);
    expect(config.applications[1]?.buildType).toBe("dockerfile");
    expect(config.composes[0]?.domain?.serviceName).toBe("frontend");
    expect(config.databases.map((d) => d.engine)).toEqual(["mysql", "redis"]);
    expect(config.backups).toMatchObject({ enabled: true, bucket: "acme-backups" });

    await downloadAndValidate(page);
  });

  test("extra resources and More settings built in the UI pass terraform validate", async ({
    page,
  }) => {
    await open(page);
    await openPart(page, "services");
    await page.getByTestId("applications-add-docker").click();
    const app = page.getByTestId("applications-0");
    await app.getByLabel("Image", { exact: true }).fill("ghcr.io/acme/api:1.2");
    await page.getByTestId("applications-0-extra-toggle").click();
    await page.getByTestId("applications-0-extra-more").click();
    await page.getByTestId("applications-0-extra-more-filter").fill("memory");
    await page.locator("#applications-0-extra-memory_limit").fill("512m");

    await openPart(page, "resources");
    const add = async (query: string, option: string) => {
      await page.getByTestId("resources-add").click();
      await page.getByTestId("resource-picker-input").fill(query);
      await page.getByTestId(option).click();
      await expect(page.getByTestId("resource-picker")).toHaveCount(0);
    };
    // Each example links to the application and to the SSH key, so the references are real.
    await add("port", "picker-port");
    await add("mount", "picker-mount");
    await add("redirect", "picker-redirect");
    await add("schedule", "picker-schedule");
    await add("ssh key", "picker-ssh_key");
    await add("server", "picker-server");
    await add("registry", "picker-registry");
    await add("network", "picker-network");
    await add("destination", "picker-destination");

    // An input variable.
    const user = "resources-6-attr-username";
    await page.getByTestId(`${user}-source`).click();
    await page.getByTestId(`${user}-source-variable`).click();
    await expect
      .poll(() => decodeConfig(searchOf(page)).resources[6]?.attributes.username)
      .toEqual({ kind: "variable" });
    await page.locator(`#${user}-description`).fill("The user of the registry");
    await expect
      .poll(() => decodeConfig(searchOf(page)).resources[6]?.attributes.username)
      .toEqual({ kind: "variable", description: "The user of the registry" });
    // A nested object.
    const ipam = "resources-7-attr-ipam";
    if ((await page.getByTestId(`${ipam}-add`).count()) > 0) {
      await page.getByTestId(`${ipam}-add`).click();
    }
    await page.locator(`#${ipam}-driver`).fill("default");
    // A list.
    const flags = "resources-8-attr-additional_flags";
    await page.getByTestId(`${flags}-add`).click();
    await page.locator(`#${flags}-1`).fill("--fast-list");

    await expect
      .poll(() => decodeConfig(searchOf(page)).resources[8]?.attributes.additional_flags)
      .toEqual({
        kind: "list",
        items: [
          { kind: "string", value: "--s3-no-check-bucket" },
          { kind: "string", value: "--fast-list" },
        ],
      });
    await expect
      .poll(() => decodeConfig(searchOf(page)).resources[7]?.attributes.ipam)
      .toMatchObject({
        kind: "object",
        attributes: { driver: { kind: "string", value: "default" } },
      });
    const config = decodeConfig(searchOf(page));
    expect(config.resources.map((r) => r.type)).toEqual([
      "dokploy_port",
      "dokploy_mount",
      "dokploy_redirect",
      "dokploy_schedule",
      "dokploy_ssh_key",
      "dokploy_server",
      "dokploy_registry",
      "dokploy_network",
      "dokploy_destination",
    ]);
    expect(config.resources[0]?.attributes.application_id).toEqual({
      kind: "ref",
      target: { kind: "application", index: 0 },
      attribute: "id",
    });
    expect(config.resources[5]?.attributes.ssh_key_id).toMatchObject({ kind: "ref" });
    expect(config.resources[6]?.attributes.password).toEqual({ kind: "secret" });
    expect(config.resources[6]?.attributes.username).toMatchObject({ kind: "variable" });
    expect(config.applications[0]?.extra).toEqual({
      memory_limit: { kind: "string", value: "512m" },
    });
    await expect(page.getByTestId("tile-resources")).not.toHaveAccessibleName(/Check a field/);

    await downloadAndValidate(page);
  });
});
