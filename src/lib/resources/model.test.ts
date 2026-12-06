import { describe, expect, it } from "vitest";

import { Config, DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";
import { decodeConfig, encodeConfig } from "@/lib/url-state";

import { combinedExampleConfig, exampleConfig, RESOURCE_EXAMPLES } from "./fixtures";
import { AttributeMap, ExtraResources, MAX_DEPTH, newResourceKey, value as v } from "./model";

/** Share links that the app wrote before the config had extra resources. */
const OLD_LINKS: [string, string][] = [
  [
    "full-stack",
    "1.pVXbbtswDP0XYY-Jk7a7FHlr1wLbSzusxV6GopAlxtEii5osOwuC_PuoS5xLEyzA3mLykDw8JJUVsw5_gfBssmKG18AmbNpqPWw8F3O2HjBurVaCe4WmYZOfPWoBJRuwBlsn6HPF_NIGc6X8rA0eXBhwZKiXQ3QVGRxYbJRHt-yjS8eNmAUQVyYUkxh_UboZNsQpVC_gD6-thkJgTTEWHTmuxuPxgM28t0TKuxYoGEwXCc4hVHh4vLt_vX_4QSEd123gRq3KVoROqNYGd3fzfHN783T_-uXx6XkH_G61ytIUd7fRuV6z9UsIzApwqwhPVZVDU4MJfCV0J1TR_ECVymFrD3VJOfd1oZ4Tka-STS4ur95_-Pjpmozczx6ISWN5qNWnHIUcJEfZKi2fU32JYg5uqjTEzjcjnCGvQ703fBOePKrmVTB4x2Gq5qMUMukuiovx0YElwNGZXW8nNuW6gfUxKmfJ-d_0KO-ZFF8GjAA0ITjc_nwiR-g5vjhaPAb8q25YZsoJrlMCwnzzteyqVaMJC6NMuKtzF_Ccs9xL_OY6sxDfaPHIWowkWI3LUZrGMHuLZa3pTqh97nnJD3QjhK8c2Sg9iUEHkK9329uy-a1jW5Uyu4ZTeO4Ul6G1bURvOhWDpsK9iGw4gXcgVaDc45NhB6FVeUC7t-zlJF3SN6myIjAvNdBVp6FLaLwy8anNg3eXww08vgKdkuCy77PGVk41dxDLSosqbkDco8loxIXA1vihkoW7LESPbmjAdDV5_8qWhhcXB-dhmjv1HFThqaRHqfUY5m_Qq-nef8HmHlUj0EmKyXKkzUgKZUyj07WcRgDtWRAsIzCSgI72Ooq12afbHT3DkUXa36ktHi4pqkzP9F8",
  ],
  [
    "gitlab-app",
    "1.PY5LDsIwDETv4jUI8Ue9ARtW7BCLNDGtIY0jJy2qqt4dR0hd-nn0ZiYwMXqyJhOHBNVjgmA6hEo5wQowDCQcOgxZmcNBWeJerEYmyGMs0YayN7V--BtQFHTjuhHuoyLByIkyy7g4azHBtiVmKOgdhd9o89VBtd3tD8fT-aLQ5PamS1I0pWtRbopjVklP3t3__Y7tB-VFHmF-zj8",
  ],
];

/** The full-stack preset with ten extra resources of the kind that a user adds most. */
function fullStackWithTen(): Config {
  const full = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
  const pick = [
    "dokploy_domain",
    "dokploy_port",
    "dokploy_mount",
    "dokploy_redirect",
    "dokploy_schedule",
    "dokploy_volume_backup",
    "dokploy_postgres",
    "dokploy_network",
    "dokploy_registry",
    "dokploy_web_server_backup",
  ];
  const resources = pick.flatMap((type) => RESOURCE_EXAMPLES.filter((r) => r.type === type));
  return {
    ...full,
    resources: [...resources, ...RESOURCE_EXAMPLES.filter((r) => r.key === "destination")],
  };
}

describe("extra resources in the config", () => {
  it("defaults to no extra resources", () => {
    expect(DEFAULT_CONFIG.resources).toEqual([]);
    expect(Config.parse({}).resources).toEqual([]);
  });

  it.each(OLD_LINKS)("opens an old %s link", (id, link) => {
    expect(decodeConfig(link)).toEqual(PRESETS.find((p) => p.id === id)?.config);
  });

  it.each(RESOURCE_EXAMPLES.map((r) => [r.type, exampleConfig(r.type)] as const))(
    "%s: the example config survives Config.parse and the share link",
    (_, config) => {
      expect(config).toBeDefined();
      expect(Config.parse(config)).toEqual(config);
      expect(decodeConfig(encodeConfig(config ?? DEFAULT_CONFIG))).toEqual(config);
    },
  );

  it("keeps the combined example through the share link", () => {
    const config = combinedExampleConfig();
    expect(Config.parse(config)).toEqual(config);
    expect(decodeConfig(encodeConfig(config))).toEqual(config);
  });

  it("keeps the full-stack share link with ten extra resources short", () => {
    const link = encodeConfig(fullStackWithTen()) ?? "";
    expect(decodeConfig(link)).toEqual(fullStackWithTen());
    expect(link.length).toBeLessThan(5000);
  });

  it("drops a damaged resource and keeps the others", () => {
    const resources = ExtraResources.parse([
      { key: "tag", type: "dokploy_tag", name: "t", attributes: { name: v.string("prod") } },
      { key: "BAD KEY", type: "dokploy_tag", name: "t", attributes: {} },
      { key: "x", type: "aws_instance", name: "t", attributes: {} },
      { key: "tag", type: "dokploy_tag", name: "again", attributes: {} },
      "text",
    ]);
    expect(resources.map((r) => r.key)).toEqual(["tag"]);
    expect(ExtraResources.parse({ a: 1 })).toEqual([]);
  });

  it("drops a damaged attribute and keeps the others", () => {
    let deep = v.string("x");
    for (let i = 0; i < MAX_DEPTH; i++) deep = v.object({ a: deep });
    const input: unknown = JSON.parse(
      JSON.stringify({
        name: v.string("ok"),
        count: { kind: "number", value: "1" },
        Upper: v.string("x"),
        deep,
        expr: v.expr("var.x; rm -rf /"),
        ok_expr: v.expr("var.dokploy_endpoint"),
      }).replace("{", '{"__proto__":{"kind":"string","value":"x"},'),
    );
    const attributes = AttributeMap.parse(input);
    expect(Object.keys(attributes)).toEqual(["name", "ok_expr"]);
  });

  it("falls back to no extra attributes for a damaged value", () => {
    const config = Config.parse({ applications: [{ name: "web", extra: "bad" }] });
    expect(config.applications[0]?.extra).toEqual({});
    expect(
      Config.parse({ applications: [{ name: "web" }] }).applications[0]?.extra,
    ).toBeUndefined();
  });

  it("gives a new key that the list does not use", () => {
    expect(newResourceKey([])).toBe("r1");
    expect(newResourceKey([{ key: "r2" }, { key: "x" }])).toBe("r3");
    expect(newResourceKey([{ key: "r2" }])).toBe("r3");
  });
});
