import { describe, expect, it } from "vitest";

import { DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";
import { decodeConfig, encodeConfig, SearchParams } from "@/lib/url-state";

describe("url state", () => {
  it.each(PRESETS)("gives back the config of $id", ({ config }) => {
    expect(decodeConfig(encodeConfig(config))).toEqual(config);
  });

  it("writes no param for the default config", () => {
    expect(encodeConfig(DEFAULT_CONFIG)).toBeUndefined();
    expect(decodeConfig(undefined)).toEqual(DEFAULT_CONFIG);
  });

  it("keeps the full-stack param short", () => {
    const full = PRESETS.find((p) => p.id === "full-stack");
    expect(full).toBeDefined();
    expect(encodeConfig(full?.config ?? DEFAULT_CONFIG)?.length).toBeLessThan(1500);
  });

  it.each([
    ["no prefix", "abc"],
    ["bad base64", "1.garbage!!"],
    ["not deflate", "1.aGVsbG8"],
    ["JSON text", '{"a":1}'],
    ["an empty value", ""],
    ["the prefix only", "1."],
  ])("gives the default config for %s", (_, value) => {
    expect(decodeConfig(value)).toEqual(DEFAULT_CONFIG);
  });

  it("gives the default config for valid deflate data that is not a config", () => {
    const valid = encodeConfig(PRESETS[1]?.config ?? DEFAULT_CONFIG) ?? "";
    expect(decodeConfig(valid.slice(0, valid.length - 4))).toEqual(DEFAULT_CONFIG);
  });

  it("drops a param that is too long or not a string", () => {
    expect(SearchParams.parse({ c: "x".repeat(20001) })).toEqual({ c: undefined });
    expect(SearchParams.parse({ c: 42 })).toEqual({ c: undefined });
  });
});
