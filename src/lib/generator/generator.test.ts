import { describe, expect, it } from "vitest";

import { Application, Config, DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";

function terraform(config: Config): string {
  return generate(config)
    .filter((f) => f.path.endsWith(".tf"))
    .map((f) => f.content)
    .join("\n");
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

function sensitiveVariables(tf: string): Set<string> {
  const out = new Set<string>();
  for (const m of tf.matchAll(/^variable "([^"]+)" \{\n([^}]*)\}/gm)) {
    if (m[2]?.includes("sensitive   = true")) out.add(`var.${m[1]}`);
  }
  return out;
}

describe("presets", () => {
  it.each(PRESETS.map((p) => [p.id, p.config] as const))("%s is a valid config", (_, config) => {
    expect(Config.parse(config)).toEqual(config);
  });
});

describe("generate", () => {
  it.each(PRESETS.map((p) => [p.id, terraform(p.config)] as const))(
    "%s: each reference points to a declared block",
    (_, tf) => {
      const names = declared(tf);
      const refs = tf.matchAll(/(?<![\w."])((?:data\.)?dokploy_\w+\.\w+|var\.\w+)/g);
      for (const [, address] of refs) expect(names).toContain(address);
    },
  );

  it.each(PRESETS.map((p) => [p.id, terraform(p.config)] as const))(
    "%s: each secret goes from a sensitive variable to a write-only argument",
    (_, tf) => {
      const sensitive = sensitiveVariables(tf);
      for (const m of tf.matchAll(/^\s*(\w+_wo) += (\S+)$/gm)) expect(sensitive).toContain(m[2]);
      expect(tf).not.toMatch(
        /^\s*(database_password|database_root_password|access_key|secret_access_key|webhook_url|password|secret) +=/m,
      );
      expect(tf).toMatch(/api_key += var\.dokploy_api_key/);
      expect(sensitive).toContain("var.dokploy_api_key");
    },
  );

  it("puts no secret value in a file", () => {
    const full = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
    const example =
      generate(full).find((f) => f.path === "terraform.tfvars.example")?.content ?? "";
    for (const line of example.trim().split("\n")) {
      expect(line).toMatch(/= ("https:\/\/dokploy\.example\.com"|"")$/);
    }
  });

  it("gives unique Terraform names to services with the same name", () => {
    const app = Application.parse({ name: "web", domain: { host: "a.example.com" } });
    const tf = terraform({ ...DEFAULT_CONFIG, applications: [app, app, { ...app, name: "Web" }] });
    expect(tf).toContain('resource "dokploy_application" "web" {');
    expect(tf).toContain('resource "dokploy_application" "web_2" {');
    expect(tf).toContain('resource "dokploy_application" "web_3" {');
    expect(tf).toContain("application_id   = dokploy_application.web_3.id");
  });

  it("uses the default environment of the project when dev is off", () => {
    const app = Application.parse({ environment: "dev" });
    const project = { ...DEFAULT_CONFIG.project, dev: false };
    const tf = terraform({ ...DEFAULT_CONFIG, project, applications: [app] });
    expect(tf).not.toContain("dokploy_environment");
    expect(tf).toContain("environment_id = dokploy_project.main.production_environment_id");
  });

  it("pins the provider to the minor version of the config", () => {
    const versions = generate(DEFAULT_CONFIG).find((f) => f.path === "versions.tf")?.content;
    expect(versions).toContain('version = "~> 1.13"');
    expect(versions).toContain('required_version = ">= 1.11"');
  });

  it("is deterministic", () => {
    for (const { config } of PRESETS) expect(generate(config)).toEqual(generate(config));
  });
});

describe("Config", () => {
  it("replaces each invalid field with its fallback", () => {
    const config = Config.parse({
      version: "0.0.1",
      project: { name: "bad\nname", dev: "yes" },
      applications: "web",
      databases: [{ engine: "oracle", name: "db" }],
    });
    expect(config.version).toBe(DEFAULT_CONFIG.version);
    expect(config.project).toEqual(DEFAULT_CONFIG.project);
    expect(config.applications).toEqual([]);
    expect(config.databases[0]?.engine).toBe("postgres");
  });
});
