import { describe, expect, it } from "vitest";

import { Application, type Config, Database, DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";

import { setAt, getAt } from "./edit";
import { newResource, presetExists } from "./instantiate";
import { value as v } from "./model";

const FULL = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;

describe("newResource", () => {
  it("starts from the example and keeps a reference to a preset object that exists", () => {
    const config: Config = { ...DEFAULT_CONFIG, applications: [Application.parse({})] };
    const r = newResource(config, "dokploy_port", "resource", true);
    expect(r).toMatchObject({ key: "r1", type: "dokploy_port", name: "metrics" });
    expect(r.attributes.application_id).toEqual(v.ref({ kind: "application", index: 0 }));
  });

  it("drops a reference that has no target in the config", () => {
    const r = newResource(DEFAULT_CONFIG, "dokploy_port", "resource", true);
    expect(r.attributes.application_id).toBeUndefined();
    expect(r.attributes.published_port).toEqual(v.number(9100));
  });

  it("points a reference to an extra resource of the same type", () => {
    const key = { key: "k9", type: "dokploy_ssh_key", name: "deploy", attributes: {} };
    const r = newResource(
      { ...DEFAULT_CONFIG, resources: [key] },
      "dokploy_server",
      "resource",
      true,
    );
    expect(r.attributes.ssh_key_id).toEqual(v.resource("k9"));
    expect(r.key).toBe("r2");
  });

  it("points a reference to a preset object of the same type", () => {
    const r = newResource(FULL, "dokploy_backup", "resource", true);
    const postgres = FULL.databases.findIndex((d) => d.engine === "postgres");
    expect(r.attributes.service_id).toEqual(v.ref({ kind: "database", index: postgres }));
    expect(r.attributes.destination_id).toEqual(v.ref({ kind: "destination" }));
  });

  it("uses the production environment for a reference to an environment resource", () => {
    const r = newResource(DEFAULT_CONFIG, "dokploy_environment_variables", "resource", true);
    expect(r.attributes.environment_id).toEqual(
      v.ref({ kind: "environment", environment: "production" }),
    );
  });

  it("drops a reference in a list and keeps the other items", () => {
    const r = newResource(DEFAULT_CONFIG, "dokploy_application", "resource", true);
    expect(r.attributes.network_ids).toEqual(v.list());
    expect(getAt(r.attributes, ["github", "github_id"])).toBeUndefined();
  });

  it("starts empty on request and for a data source without an example", () => {
    expect(newResource(DEFAULT_CONFIG, "dokploy_port", "resource", false)).toEqual({
      key: "r1",
      type: "dokploy_port",
      name: "port",
      attributes: {},
    });
    expect(newResource(DEFAULT_CONFIG, "dokploy_project", "data", true)).toMatchObject({
      mode: "data",
      name: "project",
      attributes: {},
    });
  });

  it("gives a key that no dangling reference names", () => {
    const server = {
      key: "r1",
      type: "dokploy_server",
      name: "s",
      attributes: { ssh_key_id: v.resource("r2") },
    };
    expect(
      newResource({ ...DEFAULT_CONFIG, resources: [server] }, "dokploy_tag", "resource", false).key,
    ).toBe("r3");
  });
});

describe("presetExists", () => {
  it("knows which preset objects a config holds", () => {
    const config: Config = {
      ...DEFAULT_CONFIG,
      project: { ...DEFAULT_CONFIG.project, dev: false },
      databases: [Database.parse({})],
    };
    expect(presetExists(config, { kind: "environment", environment: "dev" })).toBe(false);
    expect(presetExists(config, { kind: "database", index: 0 })).toBe(true);
    expect(presetExists(config, { kind: "database", index: 1 })).toBe(false);
    expect(presetExists(config, { kind: "destination" })).toBe(false);
    expect(presetExists(FULL, { kind: "github" })).toBe(true);
  });
});

describe("getAt and setAt", () => {
  const base = {
    swarm: v.object({ mode: v.object({ replicated: v.object({ replicas: v.number(1) }) }) }),
  };

  it("reads and writes nested objects", () => {
    expect(getAt(base, ["swarm", "mode", "replicated", "replicas"])).toEqual(v.number(1));
    const next = setAt(base, ["swarm", "mode", "replicated", "replicas"], v.number(3));
    expect(getAt(next, ["swarm", "mode", "replicated", "replicas"])).toEqual(v.number(3));
    expect(getAt(base, ["swarm", "mode", "replicated", "replicas"])).toEqual(v.number(1));
  });

  it("creates a missing parent object and a missing list item", () => {
    expect(setAt({}, ["build", "type"], v.string("static"))).toEqual({
      build: v.object({ type: v.string("static") }),
    });
    expect(setAt({}, ["ports", "0", "target_port"], v.number(80))).toEqual({
      ports: v.objects({ target_port: v.number(80) }),
    });
  });

  it("removes an attribute for undefined and keeps the object identity when nothing is there", () => {
    const attrs = { a: v.string("x"), b: v.bool(true) };
    expect(setAt(attrs, ["a"], undefined)).toEqual({ b: v.bool(true) });
    expect(setAt(attrs, ["c"], undefined)).toBe(attrs);
  });

  it("reads through a list of objects", () => {
    const attrs = {
      ports: v.objects({ target_port: v.number(80) }, { target_port: v.number(443) }),
    };
    expect(getAt(attrs, ["ports", "1", "target_port"])).toEqual(v.number(443));
    expect(getAt(attrs, ["ports", "2", "target_port"])).toBeUndefined();
  });
});
