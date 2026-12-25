import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PROVIDER_ADDRESS, SchemaFile } from "@/lib/schema";

import {
  type AttributeDescription,
  describeResource,
  findAttribute,
  foreignKeyMap,
  resourceTypes,
} from "./describe";
import { RESOURCE_EXAMPLES } from "./fixtures";
import { PRESET_MANAGED, type PresetObjectKind } from "./preset-objects";
import { DATA_SOURCE_RULES, ENUMS, RESOURCE_RULES, type ValidatorRule } from "./rules";
import { schemaAttributes, type SchemaAttributes } from "./tree";

const file = readFileSync(
  new URL("../../../public/schemas/schema-v1.16.0.json", import.meta.url),
  "utf8",
);
const schema = SchemaFile.parse(JSON.parse(file)).provider_schemas[PROVIDER_ADDRESS];
const types = Object.keys(schema.resource_schemas);
const dataTypes = Object.keys(schema.data_source_schemas);

function flatten(list: AttributeDescription[]): AttributeDescription[] {
  return list.flatMap((a) => [a, ...flatten(a.attributes)]);
}

/** Lists each `<name>_wo` attribute of the schema with its path, at every level. */
function writeOnlyPaths(
  attributes: SchemaAttributes | undefined,
  prefix: string[] = [],
  out: string[][] = [],
): string[][] {
  for (const [name, a] of Object.entries(attributes ?? {})) {
    if (a.writeOnly) out.push([...prefix, name]);
    writeOnlyPaths(a.nested?.attributes, [...prefix, name], out);
  }
  return out;
}

function rulePaths(rule: ValidatorRule): string[] {
  switch (rule.kind) {
    case "requiredWhen":
      return [rule.attribute, rule.when.attribute];
    case "forbiddenWhen":
    case "forbiddenUnless":
      return [...rule.attributes, rule.when.attribute];
    default:
      return [...rule.attributes];
  }
}

describe("describeResource", () => {
  it("knows 54 resource types and 48 data sources", () => {
    expect(types).toHaveLength(54);
    expect(dataTypes).toHaveLength(48);
    expect(resourceTypes(schema)).toHaveLength(54);
    expect(resourceTypes(schema, "data")).toHaveLength(48);
  });

  it("has one example for each resource type, in the order of the schema", () => {
    expect(RESOURCE_EXAMPLES.map((r) => r.type)).toEqual(types);
  });

  it("gives each resource type a title, a category, and a summary", () => {
    for (const info of resourceTypes(schema)) {
      expect(info.title, info.type).not.toBe("");
      expect(info.summary, info.type).toMatch(/\.$/);
    }
    expect(resourceTypes(schema).find((t) => t.type === "dokploy_ssh_key")).toMatchObject({
      title: "SSH key",
      category: "Infrastructure",
    });
  });

  it.each([
    ...types.map((t) => [t, "resource"] as const),
    ...dataTypes.map((t) => [t, "data"] as const),
  ])("%s (%s): gives each settable attribute a kind", (type, mode) => {
    const description = describeResource(schema, type, mode);
    expect(description).toBeDefined();
    for (const a of flatten(description?.attributes ?? []).filter((x) => x.settable)) {
      expect(a.kind, `${type}.${a.path.join(".")}`).not.toBe("unsupported");
      if (a.kind === "list" || a.kind === "set" || a.kind === "map")
        expect(a.element).not.toBeNull();
    }
  });

  it.each(types)("%s: detects each write-only pair", (type) => {
    const description = describeResource(schema, type);
    for (const path of writeOnlyPaths(schemaAttributes(schema, type, "resource"))) {
      const wo = findAttribute(description?.attributes ?? [], path);
      const basePath = [...path.slice(0, -1), (path.at(-1) ?? "").replace(/_wo$/, "")];
      const base = findAttribute(description?.attributes ?? [], basePath);
      expect(wo?.companionOf, path.join(".")).toBe(basePath.at(-1));
      expect(wo?.settable).toBe(false);
      expect(base?.secret, basePath.join(".")).toBe("write-only");
      expect(base?.writeOnly?.attribute).toBe(path.at(-1));
      expect(base?.settable).toBe(true);
    }
  });

  it("marks a secret as required when the provider needs exactly one form", () => {
    const postgres = describeResource(schema, "dokploy_postgres");
    expect(findAttribute(postgres?.attributes ?? [], ["database_password"])?.required).toBe(true);
    const mysql = describeResource(schema, "dokploy_mysql");
    expect(findAttribute(mysql?.attributes ?? [], ["database_root_password"])?.required).toBe(
      false,
    );
  });

  it("puts settable attributes first, with name and the required ones at the top", () => {
    const attributes = describeResource(schema, "dokploy_postgres")?.attributes ?? [];
    expect(attributes[0]?.name).toBe("name");
    const firstOptional = attributes.findIndex((a) => !a.required);
    expect(attributes.slice(firstOptional).every((a) => !a.required)).toBe(true);
    const firstHidden = attributes.findIndex((a) => !a.settable);
    expect(attributes.slice(firstHidden).every((a) => !a.settable)).toBe(true);
    expect(findAttribute(attributes, ["swarm"])?.group).toBe("common");
  });

  it("marks the attributes that a preset controls", () => {
    const attributes = describeResource(schema, "dokploy_application", "resource", {
      preset: "application",
    })?.attributes;
    expect(findAttribute(attributes ?? [], ["github"])?.managed).toBe(true);
    expect(findAttribute(attributes ?? [], ["memory_limit"])?.managed).toBe(false);
  });

  it("names only attributes of the schema in the preset table", () => {
    const typeOf: Record<PresetObjectKind, string[]> = {
      project: ["dokploy_project"],
      environment: ["dokploy_environment"],
      application: ["dokploy_application"],
      applicationDomain: ["dokploy_domain"],
      compose: ["dokploy_compose"],
      composeDomain: ["dokploy_domain"],
      database: ["dokploy_postgres", "dokploy_mysql", "dokploy_mongo", "dokploy_libsql"],
      destination: ["dokploy_destination"],
      backup: ["dokploy_backup"],
      notification: [
        "dokploy_discord_notification",
        "dokploy_slack_notification",
        "dokploy_email_notification",
      ],
    };
    for (const [kind, list] of Object.entries(typeOf)) {
      const known = new Set(
        list.flatMap((t) => Object.keys(schemaAttributes(schema, t, "resource") ?? {})),
      );
      const managed = Object.entries(PRESET_MANAGED).find(([k]) => k === kind)?.[1] ?? [];
      for (const name of managed) expect(known, `${kind}.${name}`).toContain(name);
    }
  });
});

describe("foreign keys", () => {
  it("maps each id attribute or lists it as an id from outside Dokploy", () => {
    const { mapped, external, unmapped } = foreignKeyMap(schema);
    expect(unmapped.map((e) => `${e.mode} ${e.type}.${e.path}`)).toEqual([]);
    expect(mapped.length).toBeGreaterThan(60);
    expect(external.length).toBe(14);
  });

  it("points each mapped key to block types of the schema", () => {
    for (const { type, path, reference } of foreignKeyMap(schema).mapped) {
      expect(reference?.types.length, `${type}.${path}`).toBeGreaterThan(0);
      for (const target of reference?.types ?? []) {
        const [mode, name] = target.startsWith("data.")
          ? (["data", target.slice(5)] as const)
          : (["resource", target] as const);
        const attributes = schemaAttributes(schema, name, mode);
        expect(
          attributes?.[reference?.attribute ?? ""],
          `${target}.${reference?.attribute}`,
        ).toBeDefined();
      }
    }
  });

  it("suggests the preset objects for an environment", () => {
    const app = describeResource(schema, "dokploy_application");
    expect(findAttribute(app?.attributes ?? [], ["environment_id"])?.reference).toMatchObject({
      types: ["dokploy_environment", "data.dokploy_environment"],
      presets: ["environment"],
    });
    expect(findAttribute(app?.attributes ?? [], ["github", "github_id"])?.reference).toMatchObject({
      types: ["data.dokploy_github_provider"],
      presets: ["github"],
    });
  });
});

function checkRulePaths(
  table: Readonly<Record<string, readonly ValidatorRule[]>>,
  mode: "resource" | "data",
) {
  for (const [type, rules] of Object.entries(table)) {
    const attributes = schemaAttributes(schema, type, mode);
    expect(attributes, type).toBeDefined();
    for (const path of rules.flatMap(rulePaths)) {
      let level = attributes;
      for (const part of path.split(".")) {
        expect(level?.[part], `${mode} ${type}.${path}`).toBeDefined();
        level = level?.[part]?.nested?.attributes;
      }
    }
  }
}

describe("rules", () => {
  it("names only attributes of the schema", () => {
    checkRulePaths(RESOURCE_RULES, "resource");
    checkRulePaths(DATA_SOURCE_RULES, "data");
  });

  it("names only string attributes in the enum table", () => {
    for (const key of Object.keys(ENUMS)) {
      const [type = "", ...path] = key.split(".");
      const found = findAttribute(describeResource(schema, type)?.attributes ?? [], path);
      expect(found?.kind === "string" || found?.element === "string", key).toBe(true);
    }
  });

  it("uses only allowed values in the examples", () => {
    for (const r of RESOURCE_EXAMPLES) {
      for (const [name, value] of Object.entries(r.attributes)) {
        const allowed = ENUMS[`${r.type}.${name}`];
        if (allowed !== undefined && value.kind === "string")
          expect(allowed).toContain(value.value);
      }
    }
  });
});
