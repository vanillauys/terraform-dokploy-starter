import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { loadProviderSchema, PROVIDER_ADDRESS, SchemaFile } from "@/lib/schema";

const file = readFileSync(
  new URL("../../public/schemas/schema-v1.13.0.json", import.meta.url),
  "utf8",
);

function serve(body: string) {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(body)));
}

describe("loadProviderSchema", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives the same schema as one parse of the full file", async () => {
    serve(file);
    const expected = SchemaFile.parse(JSON.parse(file)).provider_schemas[PROVIDER_ADDRESS];
    await expect(loadProviderSchema("1.13.0")).resolves.toEqual(expected);
  });

  it("rejects a file with a bad schema version", async () => {
    serve(file.replaceAll('"version":0', '"version":"zero"'));
    await expect(loadProviderSchema("1.13.0")).rejects.toThrow();
  });
});
