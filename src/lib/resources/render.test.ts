import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { Application, type Config, DEFAULT_CONFIG, NotificationEvents } from "@/lib/config";
import { generate, type Problem } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { PROVIDER_ADDRESS, SchemaFile } from "@/lib/schema";

import { combinedExampleConfig, exampleConfig, RESOURCE_EXAMPLES } from "./fixtures";
import {
  type AttrValue,
  type Attributes,
  DANGLING_INDEX,
  type ExtraResource,
  value as v,
} from "./model";
import { hasExtras, isMissingRequired } from "./render";
import { ENUMS } from "./rules";
import { schemaAttributes, type SchemaAttribute, type SchemaAttributes } from "./tree";
import { validateConfig } from "./validate";

const file = readFileSync(
  new URL("../../../public/schemas/schema-v1.13.0.json", import.meta.url),
  "utf8",
);
const schema = SchemaFile.parse(JSON.parse(file)).provider_schemas[PROVIDER_ADDRESS];

function run(config: Config): { tf: string; problems: Problem[]; files: Map<string, string> } {
  const problems: Problem[] = [];
  const files = new Map(generate(config, { schema, problems }).map((f) => [f.path, f.content]));
  const tf = [...files]
    .filter(([path]) => path.endsWith(".tf"))
    .map(([, c]) => c)
    .join("\n");
  return { tf, problems, files };
}

function declared(tf: string): Set<string> {
  const out = new Set<string>();
  for (const m of tf.matchAll(/^(resource|data|variable) "([^"]+)"(?: "([^"]+)")? \{/gm)) {
    const [, kind, a, b] = m;
    if (kind === "resource") out.add(`${a}.${b}`);
    if (kind === "data") out.add(`data.${a}.${b}`);
    if (kind === "variable") out.add(`var.${a}`);
  }
  return out;
}

/** The variables of the files, with their flags. */
function variables(tf: string): Map<string, { sensitive: boolean; ephemeral: boolean }> {
  const out = new Map<string, { sensitive: boolean; ephemeral: boolean }>();
  for (const m of tf.matchAll(/^variable "([^"]+)" \{\n([^}]*)\}/gm)) {
    out.set(`var.${m[1]}`, {
      sensitive: /sensitive += true/.test(m[2] ?? ""),
      ephemeral: /ephemeral += true/.test(m[2] ?? ""),
    });
  }
  return out;
}

/** The names of each sensitive attribute of the schema, at every level. */
function sensitiveNames(
  attributes: SchemaAttributes | undefined,
  out = new Set<string>(),
): Set<string> {
  for (const [name, a] of Object.entries(attributes ?? {})) {
    if (a.sensitive && !a.writeOnly && a.type !== undefined) out.add(name);
    sensitiveNames(a.nested?.attributes, out);
  }
  return out;
}

const project = (key: string): ExtraResource => ({
  key,
  type: "dokploy_project",
  name: "main",
  attributes: { name: v.string(key) },
});

const CASES = [
  ...RESOURCE_EXAMPLES.map((r) => [r.type, exampleConfig(r.type) ?? DEFAULT_CONFIG] as const),
  ["combined", combinedExampleConfig()] as const,
];

describe("generate with extra resources", () => {
  it.each(CASES)("%s: reports no problem", (_, config) => {
    expect(run(config).problems).toEqual([]);
  });

  it.each(CASES)("%s: each reference points to a declared block", (_, config) => {
    const { tf } = run(config);
    const names = declared(tf);
    for (const [, address] of tf.matchAll(/(?<![\w."])((?:data\.)?dokploy_\w+\.\w+|var\.\w+)/g)) {
      expect(names).toContain(address);
    }
  });

  it.each(CASES)("%s: each secret comes from a sensitive variable", (_, config) => {
    const { tf, files } = run(config);
    const vars = variables(tf);
    for (const m of tf.matchAll(/^\s*(\w+_wo) += (\S+)$/gm)) {
      expect(vars.get(m[2] ?? ""), m[1]).toEqual({ sensitive: true, ephemeral: true });
    }
    const names = new Set<string>();
    for (const r of config.resources)
      sensitiveNames(schemaAttributes(schema, r.type, "resource"), names);
    for (const m of tf.matchAll(/^\s*(\w+) += (.+)$/gm)) {
      if (!names.has(m[1] ?? "") || m[2] === "{") continue;
      expect(vars.get(m[2] ?? "")?.sensitive, `${m[1]} = ${m[2]}`).toBe(true);
    }
    for (const line of (files.get("terraform.tfvars.example") ?? "").trim().split("\n")) {
      const [name = ""] = line.split(" ");
      if (vars.get(`var.${name}`)?.sensitive) expect(line).toMatch(/= ""$/);
    }
  });

  it("is deterministic", () => {
    const config = combinedExampleConfig();
    expect(run(config).files).toEqual(run(config).files);
  });

  it("writes the extra resources to resources.tf and lists them in the README", () => {
    const { files } = run(exampleConfig("dokploy_backup") ?? DEFAULT_CONFIG);
    expect(files.get("resources.tf")).toContain('resource "dokploy_backup" "db_nightly" {');
    expect(files.get("README.md")).toContain("`dokploy_backup.db_nightly`");
    expect(files.get("README.md")).toContain("`postgres_app_db_database_password`");
  });

  it.each(PRESETS.filter((p) => !hasExtras(p.config)).map((p) => [p.id, p.config] as const))(
    "%s: the schema does not change the preset files",
    (_, config) => {
      expect(generate(config, { schema })).toEqual(generate(config));
    },
  );

  it.each(PRESETS.filter((p) => hasExtras(p.config)).map((p) => [p.id, p.config] as const))(
    "%s: the phase 2 preset gives resources.tf with no problem",
    (_, config) => {
      const problems: Problem[] = [];
      const files = generate(config, { schema, problems });
      expect(problems).toEqual([]);
      expect(files.map((f) => f.path)).toContain("resources.tf");
      expect(generate(config).map((f) => f.path)).not.toContain("resources.tf");
    },
  );

  it("gives the same problems through validateConfig", () => {
    const config = { ...DEFAULT_CONFIG, resources: [tag({ colour: v.string("x") })] };
    expect(validateConfig(config, schema)).toEqual(run(config).problems);
    expect(validateConfig(DEFAULT_CONFIG, schema)).toEqual([]);
  });

  it("leaves out the extra resources without a schema, and says so", () => {
    const config = exampleConfig("dokploy_tag") ?? DEFAULT_CONFIG;
    const problems: Problem[] = [];
    const files = generate(config, { problems });
    expect(files.some((f) => f.path === "resources.tf")).toBe(false);
    expect(problems).toMatchObject([{ owner: { kind: "config" }, severity: "warning" }]);
  });

  it("gives unique labels next to the preset blocks", () => {
    const { tf } = run({ ...DEFAULT_CONFIG, resources: [project("a"), project("b")] });
    expect(tf).toContain('resource "dokploy_project" "main" {');
    expect(tf).toContain('resource "dokploy_project" "main_2" {');
    expect(tf).toContain('resource "dokploy_project" "main_3" {');
  });
});

function problemsOf(resources: ExtraResource[], extra: Partial<Config> = {}): Problem[] {
  return run({ ...DEFAULT_CONFIG, ...extra, resources }).problems;
}

const tag = (attributes: Attributes, key = "t"): ExtraResource => ({
  key,
  type: "dokploy_tag",
  name: key,
  attributes,
});

describe("problems", () => {
  it.each<[string, ExtraResource[], string, string]>([
    [
      "an unknown type",
      [{ key: "x", type: "dokploy_nothing", name: "x", attributes: {} }],
      "",
      "no resource type",
    ],
    [
      "an unknown attribute",
      [tag({ name: v.string("a"), colour: v.string("red") })],
      "colour",
      "no attribute",
    ],
    [
      "a computed attribute",
      [tag({ name: v.string("a"), created_at: v.string("x") })],
      "created_at",
      "Terraform sets",
    ],
    ["a wrong kind", [tag({ name: v.number(1) })], "name", "needs a string"],
    ["a missing required attribute", [tag({ color: v.string("#fff") })], "name", "requires it"],
    [
      "a dangling reference",
      [tag({ name: v.resource("nothing", "name") })],
      "name",
      "No extra resource",
    ],
    [
      "a reference to an unknown attribute",
      [tag({ name: v.string("a") }, "a"), tag({ name: v.resource("a", "nope") }, "b")],
      "name",
      "has no attribute nope",
    ],
    [
      "a reference cycle",
      [tag({ name: v.resource("b", "name") }, "a"), tag({ name: v.resource("a", "name") }, "b")],
      "name",
      "cycle",
    ],
    [
      "a missing preset object",
      [tag({ name: v.ref({ kind: "application", index: 3 }, "name") })],
      "name",
      "application 4",
    ],
    ["an undeclared expression", [tag({ name: v.expr("var.nothing") })], "name", "not declared"],
    [
      "a literal secret",
      [
        {
          key: "k",
          type: "dokploy_ssh_key",
          name: "k",
          attributes: {
            name: v.string("k"),
            public_key: v.string("ssh"),
            private_key: v.string("x"),
          },
        },
      ],
      "private_key",
      "Use a secret",
    ],
    [
      "a write-only companion",
      [
        {
          key: "k",
          type: "dokploy_ssh_key",
          name: "k",
          attributes: {
            name: v.string("k"),
            public_key: v.string("ssh"),
            private_key_wo: v.secret(),
          },
        },
      ],
      "private_key_wo",
      "Set private_key as a secret",
    ],
    [
      "a value outside the allowed list",
      [
        {
          key: "n",
          type: "dokploy_network",
          name: "n",
          attributes: { name: v.string("n"), driver: v.string("macvlan") },
        },
      ],
      "driver",
      "Use one of",
    ],
  ])("reports %s", (_, resources, path, message) => {
    const problems = problemsOf(resources);
    const found = problems.find((p) => p.path.join(".") === path && p.message.includes(message));
    expect(found, JSON.stringify(problems)).toBeDefined();
  });

  it("writes valid HCL for bad input: the bad value is left out", () => {
    const { tf } = run({
      ...DEFAULT_CONFIG,
      resources: [tag({ name: v.number(1), colour: v.string("x"), created_at: v.string("x") })],
    });
    expect(tf).toContain('resource "dokploy_tag" "t" {\n}');
  });

  it("reports a broken provider rule", () => {
    const problems = problemsOf([
      {
        key: "d",
        type: "dokploy_domain",
        name: "d",
        attributes: { host: v.string("a.example.com") },
      },
    ]);
    expect(problems.map((p) => p.message)).toContain(
      "Set exactly one of application_id and compose_id.",
    );
  });

  it("keeps the preset value when an extra attribute names a managed attribute", () => {
    const app = Application.parse({
      name: "web",
      extra: { name: v.string("x"), memory_limit: v.string("1") },
    });
    const { tf, problems } = run({ ...DEFAULT_CONFIG, applications: [app] });
    expect(tf).toMatch(/name += "web"/);
    expect(tf).toContain('memory_limit = "1"');
    expect(problems).toMatchObject([
      {
        owner: { kind: "preset", object: { kind: "application", index: 0 } },
        path: ["name"],
        severity: "warning",
      },
    ]);
  });

  it("reports a broken rule that an extra attribute on a preset block makes", () => {
    const app = Application.parse({
      name: "web",
      extra: {
        replicas: v.number(2),
        swarm: v.object({ mode: v.object({ global: v.object({}) }) }),
      },
    });
    const { problems } = run({ ...DEFAULT_CONFIG, applications: [app] });
    expect(problems.map((p) => p.message)).toContain(
      "Set replicas or swarm.mode, not both. Dokploy uses swarm.mode when both are set.",
    );
  });

  it("writes a secret of a preset block to a write-only argument", () => {
    const config: Config = {
      ...DEFAULT_CONFIG,
      notifications: [
        {
          type: "discord",
          name: "d",
          events: NotificationEvents.parse({}),
          extra: { decoration: v.bool(false) },
        },
      ],
    };
    const { tf, problems } = run(config);
    expect(problems).toEqual([]);
    expect(tf).toMatch(
      /webhook_url_wo += var\.discord_d_webhook_url\n\s+webhook_url_wo_version = 1/,
    );
    expect(tf).toContain("decoration = false");
  });
});

/** Builds a value from the schema alone: the required attributes, filled by kind. */
function sample(a: SchemaAttribute, key: string): AttrValue {
  if (a.nested) {
    const attributes = required(a.nested.attributes, key);
    return a.nested.mode === "single" ? v.object(attributes) : v.objects(attributes);
  }
  if (a.sensitive) return v.secret();
  const t = a.type;
  if (t === "number") return v.number(1);
  if (t === "bool") return v.bool(true);
  if (Array.isArray(t) && t[0] === "map") return v.map({ key: "value" });
  const allowed = ENUMS[key]?.[0];
  if (Array.isArray(t)) return v.strings(allowed ?? "value");
  return v.string(allowed ?? "value");
}

function required(attributes: SchemaAttributes, prefix: string): Attributes {
  const out: Attributes = {};
  for (const [name, a] of Object.entries(attributes)) {
    const wo = attributes[`${name}_wo`];
    const needsSecret = wo?.writeOnly === true && wo.description.includes("Set exactly one of");
    if (a.required || needsSecret) out[name] = sample(a, `${prefix}.${name}`);
  }
  return out;
}

describe("a config from the schema alone", () => {
  it.each(Object.keys(schema.resource_schemas))("%s: prints valid HCL", (type) => {
    const attributes = required(schemaAttributes(schema, type, "resource") ?? {}, type);
    const resource: ExtraResource = { key: "x", type, name: "example", attributes };
    const { files, problems } = run({ ...DEFAULT_CONFIG, resources: [resource] });
    expect(files.get("resources.tf")).toMatch(new RegExp(`^resource "${type}" "example" \\{`, "m"));
    expect(problems.filter((p) => p.path.length > 0)).toEqual([]);
  });
});

describe("the target addresses and the dangling references", () => {
  it("writes the address of each preset block and each extra resource", () => {
    const full = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
    const targets = new Map<string, string>();
    const port: ExtraResource = {
      key: "p",
      type: "dokploy_port",
      name: "metrics",
      attributes: {
        application_id: v.ref({ kind: "application", index: 0 }),
        published_port: v.number(1),
        target_port: v.number(1),
      },
    };
    generate({ ...full, resources: [port] }, { schema, targets });
    expect(targets.get("project")).toBe("dokploy_project.main");
    expect(targets.get("environment:production")).toBe("dokploy_project.main");
    expect(targets.get("application:0")).toMatch(/^dokploy_application\./);
    expect(targets.get("github")).toBe("data.dokploy_github_provider.main");
    expect(targets.get("resource:p")).toBe("dokploy_port.metrics");
  });

  it("reports a dangling preset reference in plain words", () => {
    const { problems } = run({
      ...DEFAULT_CONFIG,
      resources: [
        {
          key: "p",
          type: "dokploy_port",
          name: "p",
          attributes: {
            application_id: v.ref({ kind: "application", index: DANGLING_INDEX }),
            published_port: v.number(1),
            target_port: v.number(1),
          },
        },
      ],
    });
    expect(problems.map((p) => p.message)).toContain(
      "The linked application was removed. Pick another target.",
    );
  });

  it("tells a missing required attribute from the other problems", () => {
    const { problems } = run({
      ...DEFAULT_CONFIG,
      resources: [
        { key: "t", type: "dokploy_tag", name: "t", attributes: { color: v.string("#fff") } },
      ],
    });
    expect(problems.filter(isMissingRequired).map((p) => p.path)).toEqual([["name"]]);
  });
});

describe("the README secrets", () => {
  it("lists a secret without a write-only form apart from the ephemeral ones", () => {
    const { files } = run({
      ...DEFAULT_CONFIG,
      resources: [
        {
          key: "h",
          type: "dokploy_custom_notification",
          name: "hook",
          attributes: {
            name: v.string("hook"),
            endpoint: v.string("https://example.com"),
            headers: v.map({ Authorization: v.secret() }),
          },
        },
      ],
    });
    const readme = files.get("README.md") ?? "";
    expect(readme).toContain("These variables are sensitive, but not ephemeral.");
    expect(readme).toMatch(/not ephemeral\.[^#]*custom_notification_hook_headers_authorization/);
    expect(readme).not.toContain("_wo_version");
  });

  it("keeps the rotation step only when a write-only argument exists", () => {
    expect(run(DEFAULT_CONFIG).files.get("README.md")).not.toContain("To rotate a secret");
    const full = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
    const readme = run(full).files.get("README.md") ?? "";
    expect(readme).toContain("To rotate a secret");
    expect(readme).not.toContain("not ephemeral");
  });
});
