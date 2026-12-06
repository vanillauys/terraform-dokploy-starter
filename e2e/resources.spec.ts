import type { Page } from "@playwright/test";
import { z } from "zod";

import { Application, type Config, Database, DEFAULT_CONFIG } from "@/lib/config";
import { DANGLING_INDEX, type ExtraResource, value as v } from "@/lib/resources/model";
import { decodeConfig } from "@/lib/url-state";

import {
  codeRegion,
  download,
  expect,
  expectPreview,
  fileOf,
  filesOf,
  listedFiles,
  open,
  openFile,
  openPart,
  panel,
  searchOf,
  test,
  tile,
  urlOf,
} from "./fixtures";

/** The config in the URL. The page writes it 250 ms after an edit, so poll it. */
function configOf(page: Page): Config {
  return decodeConfig(searchOf(page));
}

function resource(key: string, type: string, attributes: ExtraResource["attributes"] = {}) {
  return { key, type, name: key, attributes };
}

const APP: Application = Application.parse({ name: "web" });
const API: Application = Application.parse({ name: "api" });

/** The code view after the highlighter loads. */
function highlighted(page: Page) {
  return codeRegion(page).locator('pre[data-highlighted="true"]');
}

/** Moves the focus to the page body, so that the page shortcuts work. */
async function focusBody(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

/** Opens a card of the Resources part when it is closed. */
async function expand(page: Page, id: string): Promise<void> {
  const toggle = page.locator(`#${id}-toggle`);
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
}

test.describe("the resource picker", () => {
  test("a mouse adds a resource from the example and a data source empty", async ({ page }) => {
    await open(page);
    await openPart(page, "resources");
    await expect(panel(page, "resources").getByText("Start with one of these")).toBeVisible();
    await page.getByTestId("resources-add").click();
    const picker = page.getByTestId("resource-picker");
    await expect(picker).toBeVisible();
    await expect(page.getByTestId("resource-picker-input")).toBeFocused();
    await expect(picker.getByRole("option")).toHaveCount(51);
    await page.getByTestId("picker-redirect").hover();
    await expect(page.getByTestId("resource-picker-detail")).toContainText("dokploy_redirect");
    await page.getByTestId("picker-redirect").click();
    await expect(picker).toHaveCount(0);
    await expect(page.locator("#resources-0-name")).toBeFocused();
    await expect(page.getByTestId("announcer")).toContainText("Added resource");
    await expect
      .poll(() => configOf(page).resources.map((r) => [r.type, Object.keys(r.attributes)]))
      .toEqual([["dokploy_redirect", ["regex", "replacement", "permanent"]]]);

    await page.getByTestId("resources-add").click();
    await page.getByTestId("resource-picker-mode-data").click();
    await expect(picker.getByRole("option")).toHaveCount(47);
    await page.getByTestId("resource-picker-input").fill("github");
    await expect(picker.getByRole("option")).toHaveCount(1);
    await page.getByTestId("resource-picker-empty").click();
    await expect
      .poll(() => configOf(page).resources.map((r) => [r.type, r.mode, r.attributes]))
      .toEqual([
        ["dokploy_redirect", undefined, expect.anything()],
        ["dokploy_github_provider", "data", {}],
      ]);
    await expect(page.getByTestId("resources-1-type")).toHaveText("data.dokploy_github_provider");
    // The empty data source has no lookup argument yet, so the tile marks it.
    await expect(tile(page, "resources")).toHaveAccessibleName(
      /^Resources 1 resource, 1 data source/,
    );
  });

  test("the keyboard opens the picker, filters, moves, and adds", async ({ page }) => {
    await open(page);
    await focusBody(page);
    await page.keyboard.press("r");
    await expect(page.getByTestId("resource-picker")).toBeVisible();
    await expect(tile(page, "resources")).toHaveAttribute("aria-selected", "true");
    const input = page.getByTestId("resource-picker-input");
    await expect(input).toBeFocused();
    await page.keyboard.type("port");
    await expect(input).toHaveAttribute("aria-activedescendant", "picker-port");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await expect(page.getByTestId("picker-port")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page.locator("#resources-0-name")).toBeFocused();
    await expect(page.getByTestId("resource-picker")).toHaveCount(0);
    await expect(page.locator("#resources-0-attr-published_port")).toHaveValue("9100");

    await focusBody(page);
    await page.keyboard.press("r");
    await expect(input).toBeFocused();
    await page.keyboard.type("tag");
    await expect(input).toHaveAttribute("aria-activedescendant", "picker-tag");
    await page.keyboard.press("Shift+Enter");
    await expect(page.locator("#resources-1-name")).toBeFocused();
    await expect(page.getByTestId("resource-picker")).toHaveCount(0);
    await expect
      .poll(() => configOf(page).resources.map((r) => [r.type, r.attributes]))
      .toEqual([
        ["dokploy_port", expect.anything()],
        ["dokploy_tag", {}],
      ]);

    await focusBody(page);
    await page.keyboard.press("r");
    await expect(input).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("resource-picker")).toHaveCount(0);
    await expect(page.getByTestId("resources-add")).toBeFocused();
  });

  test("the help dialog lists the R key", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toContainText(
      "Add a resource",
    );
  });
});

test.describe("the schema form", () => {
  const KINDS: Config = {
    ...DEFAULT_CONFIG,
    applications: [APP],
    resources: [
      resource("p", "dokploy_port"),
      resource("r", "dokploy_redirect"),
      resource("d", "dokploy_destination"),
      resource("n", "dokploy_network"),
      resource("h", "dokploy_custom_notification"),
      resource("s", "dokploy_security"),
    ],
  };

  test("each field kind writes the config, and a cleared field leaves it", async ({ page }) => {
    await open(page, KINDS);
    await openPart(page, "resources");

    // A number, then a cleared number.
    await expand(page, "resources-0");
    const published = page.locator("#resources-0-attr-published_port");
    await published.fill("8080");
    await expect
      .poll(() => configOf(page).resources[0]?.attributes.published_port)
      .toEqual(v.number(8080));
    await published.fill("");
    await expect
      .poll(() => Object.keys(configOf(page).resources[0]?.attributes ?? {}))
      .not.toContain("published_port");

    // An enum.
    await page.locator("#resources-0-attr-protocol").click();
    await page.getByRole("option", { name: "udp" }).click();
    await expect
      .poll(() => configOf(page).resources[0]?.attributes.protocol)
      .toEqual(v.string("udp"));

    // A tri-state bool: unset, true, false, then unset again.
    await expand(page, "resources-1");
    const permanent = page.getByTestId("resources-1-attr-permanent");
    await expect(permanent).toHaveAttribute("data-value", "unset");
    await page.getByTestId("resources-1-attr-permanent-false").click();
    await expect
      .poll(() => configOf(page).resources[1]?.attributes.permanent)
      .toEqual(v.bool(false));
    await page.getByTestId("resources-1-attr-permanent-unset").click();
    await expect
      .poll(() => Object.keys(configOf(page).resources[1]?.attributes ?? {}))
      .not.toContain("permanent");

    // A string on many lines.
    await page.locator("#resources-1-attr-regex").fill("^/old/(.*)");
    await expect
      .poll(() => configOf(page).resources[1]?.attributes.regex)
      .toEqual(v.string("^/old/(.*)"));

    // A list with an order.
    await expand(page, "resources-2");
    const flags = "resources-2-attr-additional_flags";
    await page.getByTestId(`${flags}-add`).click();
    await page.locator(`#${flags}-0`).fill("--fast-list");
    await page.getByTestId(`${flags}-add`).click();
    await page.locator(`#${flags}-1`).fill("--checksum");
    await page.getByTestId(`${flags}-1-up`).click();
    await expect
      .poll(() => configOf(page).resources[2]?.attributes.additional_flags)
      .toEqual(v.strings("--checksum", "--fast-list"));

    // A nested object that is optional: add it, fill a field, then remove it.
    await expand(page, "resources-3");
    const ipam = "resources-3-attr-ipam";
    await page.getByTestId(`${ipam}-add`).click();
    await page.locator(`#${ipam}-driver`).fill("default");
    await expect
      .poll(() => configOf(page).resources[3]?.attributes.ipam)
      .toEqual(v.object({ driver: v.string("default") }));
    await page.getByTestId(`${ipam}-remove`).click();
    await expect
      .poll(() => Object.keys(configOf(page).resources[3]?.attributes ?? {}))
      .not.toContain("ipam");

    // A map.
    await expand(page, "resources-4");
    const headers = "resources-4-attr-headers";
    await page.getByTestId(`${headers}-add`).click();
    await page.locator(`#${headers}-0-key`).fill("X-Team");
    await page.locator(`#${headers}-0-value`).fill("ops");
    await expect
      .poll(() => configOf(page).resources[4]?.attributes.headers)
      .toEqual(v.map({ "X-Team": "ops" }));

    // A secret attribute offers only the secret variable.
    await expand(page, "resources-5");
    await expect(page.getByTestId("resources-5-attr-password-source")).toHaveCount(0);
    await expect(page.getByTestId("resources-5-attr-password-field")).toContainText(
      "never enters the link",
    );
  });

  test("an object list adds and removes items", async ({ page }) => {
    await open(page, {
      ...DEFAULT_CONFIG,
      resources: [resource("vault", "dokploy_vault_provider")],
    });
    await openPart(page, "resources");
    const list = "resources-0-attr-assignments";
    await page.getByTestId(`${list}-add`).click();
    await page.getByTestId(`${list}-add`).click();
    await expect(page.getByTestId(`${list}-1-group`)).toBeVisible();
    await page.getByTestId(`${list}-0-remove`).click();
    await expect(page.getByTestId(`${list}-1-group`)).toHaveCount(0);
    await expect
      .poll(() => configOf(page).resources[0]?.attributes.assignments)
      .toEqual(v.objects({}));
  });

  test("each value source writes its value", async ({ page }) => {
    await open(page, {
      ...DEFAULT_CONFIG,
      applications: [APP],
      resources: [resource("p", "dokploy_port"), resource("r", "dokploy_redirect")],
    });
    await openPart(page, "resources");
    await expand(page, "resources-0");

    // A reference to a preset block, with the resolved HCL as helper text.
    const app = "resources-0-attr-application_id";
    await page.locator(`#${app}`).click();
    await page.getByTestId(`${app}-option-application:0`).click();
    await expect(page.getByTestId(`${app}-field`).getByTestId("ref-text")).toHaveText(
      "dokploy_application.web.id",
    );
    await expect
      .poll(() => configOf(page).resources[0]?.attributes.application_id)
      .toEqual(v.ref({ kind: "application", index: 0 }));

    // The literal fallback of a reference.
    await page.getByTestId(`${app}-source`).click();
    await page.getByTestId(`${app}-source-literal`).click();
    await page.locator(`#${app}`).fill("app-123");
    await expect
      .poll(() => configOf(page).resources[0]?.attributes.application_id)
      .toEqual(v.string("app-123"));

    // An input variable with a description.
    const port = "resources-0-attr-target_port";
    await page.getByTestId(`${port}-source`).click();
    await page.getByTestId(`${port}-source-variable`).click();
    await page.locator(`#${port}-description`).fill("The port of the container");
    await expect
      .poll(() => configOf(page).resources[0]?.attributes.target_port)
      .toEqual(v.variable("The port of the container"));

    // A secret variable.
    await expand(page, "resources-1");
    const regex = "resources-1-attr-regex";
    await page.getByTestId(`${regex}-source`).click();
    await page.getByTestId(`${regex}-source-secret`).click();
    await expect.poll(() => configOf(page).resources[1]?.attributes.regex).toEqual(v.secret());
    await expect(page.getByTestId(`${regex}-field`)).toContainText("never enters the link");

    // "Make one" adds a resource and links it.
    const target = "resources-1-attr-application_id";
    await page.locator(`#${target}`).click();
    await page.getByTestId(`${target}-create-application`).click();
    await expect
      .poll(() => configOf(page).resources.map((r) => r.type))
      .toEqual(["dokploy_port", "dokploy_redirect", "dokploy_application"]);
    const made = configOf(page).resources[2]?.key ?? "";
    await expect
      .poll(() => configOf(page).resources[1]?.attributes.application_id)
      .toEqual(v.resource(made));
    await expect(page.getByTestId(`${target}-field`).getByTestId("ref-text")).toHaveText(
      /^dokploy_application\.[a-z0-9_-]+\.id$/,
    );
  });

  test("problems show at the field, the card, and the tile, and a rule shows as guidance", async ({
    page,
  }) => {
    await open(page);
    await openPart(page, "resources");
    await page.getByTestId("resources-suggest-schedule").click();
    // No application exists, so the example drops service_id and the provider rule breaks.
    const rules = page.getByTestId("resources-0-attr-rules");
    await expect(rules).toBeVisible();
    await expect(rules.locator("li[data-broken]")).toContainText("needs service_id");
    await expect(page.getByTestId("resources-0-problems-mark")).toBeVisible();
    await expect(tile(page, "resources")).toHaveAccessibleName(/Check a field/);

    // A missing required value is calm: a badge, but no error at the field.
    await page.locator("#resources-0-attr-cron_expression").fill("");
    await expect(page.getByTestId("resources-0-attr-cron_expression-error")).toHaveCount(0);
    await expect(page.locator("#resources-0-attr-cron_expression-required")).toBeVisible();

    // A wrong enum value is an error at the field.
    await page.locator("#resources-0-attr-schedule_type").click();
    await page.getByRole("option", { name: "dokploy-server" }).click();
    await expect(rules.locator("li[data-broken]")).toHaveCount(0);
    await expect(page.getByTestId("resources-0-problems-mark")).toHaveCount(0);
  });
});

test.describe("references follow the list operations", () => {
  const LINKED: Config = {
    ...DEFAULT_CONFIG,
    applications: [APP, API],
    resources: [
      resource("port", "dokploy_port", {
        application_id: v.ref({ kind: "application", index: 1 }),
        published_port: v.number(9100),
        target_port: v.number(9100),
      }),
      resource("key", "dokploy_ssh_key", {
        name: v.string("deploy"),
        public_key: v.string("ssh-ed25519 AAAA"),
        private_key: v.secret(),
      }),
      resource("worker", "dokploy_server", {
        name: v.string("worker"),
        ip_address: v.string("203.0.113.10"),
        ssh_key_id: v.resource("key"),
      }),
    ],
  };

  test("move, duplicate, and remove keep each reference on its block", async ({ page }) => {
    await open(page, LINKED);
    await openPart(page, "services");
    const target = () => configOf(page).resources[0]?.attributes.application_id;

    await page.getByTestId("applications-1-move-up").click();
    await expect.poll(target).toEqual(v.ref({ kind: "application", index: 0 }));
    await page.getByTestId("applications-0-duplicate").click();
    await expect
      .poll(() => configOf(page).applications.map((a) => a.name))
      .toEqual(["api", "api-copy", "web"]);
    await expect.poll(target).toEqual(v.ref({ kind: "application", index: 0 }));
    await page.getByTestId("applications-1-remove").click();
    await expect.poll(() => configOf(page).applications.length).toBe(2);
    await expect.poll(target).toEqual(v.ref({ kind: "application", index: 0 }));

    // A resource keeps its key when it moves, and a copy gets a new key.
    await openPart(page, "resources");
    await page.getByTestId("resources-1-move-up").click();
    await expect
      .poll(() => configOf(page).resources.map((r) => r.key))
      .toEqual(["key", "port", "worker"]);
    await page.getByTestId("resources-2-duplicate").click();
    await expect.poll(() => configOf(page).resources.length).toBe(4);
    const copy = configOf(page).resources[3];
    expect(copy?.key).not.toBe("worker");
    expect(copy?.attributes.ssh_key_id).toEqual(v.resource("key"));
    await expand(page, "resources-3");
    await expect(page.getByTestId("resources-3-address")).toHaveText("dokploy_server.worker_copy");
  });

  test("a removed target leaves a dangling reference with a fix", async ({ page }) => {
    await open(page, LINKED);
    await openPart(page, "services");
    await page.getByTestId("applications-1-remove").click();
    await expect
      .poll(() => configOf(page).resources[0]?.attributes.application_id)
      .toEqual(v.ref({ kind: "application", index: DANGLING_INDEX }));

    await openPart(page, "resources");
    await expand(page, "resources-0");
    const field = "resources-0-attr-application_id";
    await expect(page.locator(`#${field}`)).toHaveAttribute("data-dangling", "true");
    await expect(page.getByTestId(`${field}-error`)).toContainText("Pick another target");
    await expect(page.getByTestId("resources-0-problems-mark")).toBeVisible();
    await page.locator(`#${field}`).click();
    await page.getByTestId(`${field}-option-application:0`).click();
    await expect(page.getByTestId(`${field}-error`)).toHaveCount(0);
    await expect
      .poll(() => configOf(page).resources[0]?.attributes.application_id)
      .toEqual(v.ref({ kind: "application", index: 0 }));
  });
});

test.describe("More settings on a preset item", () => {
  test("an application and a database write their extra maps", async ({ page }) => {
    await open(page, {
      ...DEFAULT_CONFIG,
      applications: [APP],
      databases: [Database.parse({ name: "app-db" })],
    });
    await openPart(page, "services");
    await expand(page, "applications-0");
    const app = "applications-0-extra";
    await page.getByTestId(`${app}-toggle`).click();
    await page.getByTestId(`${app}-more`).click();
    await page.getByTestId(`${app}-more-filter`).fill("memory");
    await page.locator(`#${app}-memory_limit`).fill("512m");
    await expect
      .poll(() => configOf(page).applications[0]?.extra)
      .toEqual({
        memory_limit: v.string("512m"),
      });
    await expect(page.getByTestId(`${app}-count`)).toHaveText("1 set");
    await expect.poll(() => configOf(page).applications[0]?.name).toBe("web");

    await openPart(page, "databases");
    await expand(page, "databases-0");
    const db = "databases-0-extra";
    await page.getByTestId(`${db}-toggle`).click();
    await page.getByTestId(`${db}-more`).click();
    await page.getByTestId(`${db}-more-filter`).fill("external");
    await page.locator(`#${db}-external_port`).fill("5433");
    await expect
      .poll(() => configOf(page).databases[0]?.extra)
      .toEqual({
        external_port: v.number(5433),
      });
    await page.locator(`#${db}-external_port`).fill("");
    await expect.poll(() => configOf(page).databases[0]?.extra).toBeUndefined();
  });
});

test.describe("resources.tf", () => {
  const STACK: Config = {
    ...DEFAULT_CONFIG,
    applications: [APP],
    resources: [
      resource("metrics", "dokploy_port", {
        application_id: v.ref({ kind: "application", index: 0 }),
        published_port: v.number(9100),
        target_port: v.number(9100),
      }),
      resource("ghcr", "dokploy_registry", {
        name: v.string("ghcr"),
        url: v.string("ghcr.io"),
        username: v.string("bot"),
        password: v.secret(),
      }),
    ],
  };

  test("the files, the preview, the summary, and the zip match generate()", async ({ page }) => {
    await open(page, STACK);
    await openPart(page, "resources");
    expect(await listedFiles(page)).toEqual([...filesOf(STACK).keys()]);
    expect(await listedFiles(page)).toContain("resources.tf");
    await page.getByTestId("side-preview").click();
    await expectPreview(page, fileOf(STACK, "resources.tf"));
    await expect(page.getByLabel("What the files create")).not.toContainText("Loading");
    await openFile(page, "README.md");
    const { files } = await download(page);
    expect(files).toEqual(filesOf(STACK));
  });

  test("a reload and the copied link keep the resources", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, STACK);
    await openPart(page, "resources");
    await expand(page, "resources-1");
    await page.locator("#resources-1-attr-username").fill("deploy-bot");
    await expect
      .poll(() => configOf(page).resources[1]?.attributes.username)
      .toEqual(v.string("deploy-bot"));
    await page.getByTestId("copy-link").click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toBe(page.url());
    // A navigation stops the requests of the highlighter, so wait for it first.
    await expect(highlighted(page)).toBeVisible();
    await page.reload();
    await openPart(page, "resources");
    await expand(page, "resources-1");
    await expect(page.locator("#resources-1-attr-username")).toHaveValue("deploy-bot");
    await expect(highlighted(page)).toBeVisible();
    await page.goto(link);
    await expect(tile(page, "resources")).toHaveAccessibleName("Resources 2 resources");
  });

  test("the files wait for the schema and never show without the extras", async ({ page }) => {
    const { promise: gate, resolve: release } = Promise.withResolvers<void>();
    await page.route("**/schemas/*.json", async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto(urlOf(STACK));
    await expect(
      page.getByTestId("files-pending").or(page.getByTestId("preview-pending")).first(),
    ).toBeVisible();
    await expect(page.getByTestId("file-list")).toHaveCount(0);
    await expect(page.getByTestId("code-region")).toHaveCount(0);
    release();
    expect(await listedFiles(page)).toContain("resources.tf");
    await expect(page.getByTestId("files-pending")).toHaveCount(0);
  });

  test("a schema error explains that the extras need it, and Try again loads it", async ({
    page,
    problems,
  }) => {
    let fail = true;
    await page.route("**/schemas/*.json", (route) =>
      fail ? route.fulfill({ status: 500, body: "" }) : route.continue(),
    );
    await page.goto(urlOf(STACK));
    await expect(page.getByTestId("schema-retry")).toBeVisible();
    await expect(page.getByRole("alert")).toContainText("extra resources need it");
    await openPart(page, "resources");
    await expect(page.getByTestId("resources-schema-error")).toBeVisible();
    fail = false;
    await page.getByTestId("schema-retry").click();
    await expect(page.getByTestId("resources-schema-error")).toHaveCount(0);
    expect(await listedFiles(page)).toContain("resources.tf");
    // The failed load logs the 500 response. The test causes it, so only that error can stay.
    const other = problems.filter((p) => !p.includes("500"));
    expect(other).toEqual([]);
    problems.length = 0;
  });
});

test("the JSON-LD FAQ equals the visible FAQ", async ({ page }) => {
  await open(page);
  const faq = page.locator("section[aria-labelledby='about-faq']");
  const questions = await faq.locator("h3").allInnerTexts();
  const answers = await faq.locator("h3 + p").allInnerTexts();
  const LdFaq = z.object({
    "@graph": z.array(
      z.object({
        "@type": z.string(),
        mainEntity: z
          .array(z.object({ name: z.string(), acceptedAnswer: z.object({ text: z.string() }) }))
          .optional(),
      }),
    ),
  });
  const data = LdFaq.parse(
    JSON.parse((await page.locator("script[type='application/ld+json']").textContent()) ?? ""),
  );
  const entities = data["@graph"].find((g) => g["@type"] === "FAQPage")?.mainEntity ?? [];
  expect(entities.map((e) => e.name)).toEqual(questions);
  expect(entities.map((e) => e.acceptedAnswer.text)).toEqual(answers);
  expect(questions).toContain("Can I add a resource that the parts do not cover?");
});
