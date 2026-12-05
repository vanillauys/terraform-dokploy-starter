import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { DEFAULT_CONFIG } from "@/lib/config";
import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { zipFiles, zipName } from "@/lib/zip";

describe("zipFiles", () => {
  it.each(PRESETS)("holds the generated files of $id", ({ config }) => {
    const files = generate(config);
    const unzipped = unzipSync(zipFiles(files));
    const content = Object.fromEntries(
      Object.entries(unzipped).map(([path, data]) => [path, strFromU8(data)]),
    );
    expect(content).toEqual(Object.fromEntries(files.map((f) => [f.path, f.content])));
  });

  it("gives the same bytes for the same config", () => {
    const files = generate(DEFAULT_CONFIG);
    expect(zipFiles(files)).toEqual(zipFiles(files));
  });

  it("names the archive after the project", () => {
    expect(zipName("full-stack")).toBe("full-stack-terraform.zip");
  });
});
