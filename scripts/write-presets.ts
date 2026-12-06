import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { generate } from "@/lib/generator";
import { PRESETS } from "@/lib/presets";
import { PROVIDER_ADDRESS, SchemaFile } from "@/lib/schema";

const out = process.argv[2];
if (!out) throw new Error("Usage: bun scripts/write-presets.ts <out-dir>");

// The phase 2 presets hold extra resources. The generator writes them only with the schema.
const text = await readFile(
  new URL("../public/schemas/schema-v1.13.0.json", import.meta.url),
  "utf8",
);
const schema = SchemaFile.parse(JSON.parse(text)).provider_schemas[PROVIDER_ADDRESS];

await rm(out, { recursive: true, force: true });
await Promise.all(
  PRESETS.map(async (preset) => {
    const dir = join(out, preset.id);
    await mkdir(dir, { recursive: true });
    await Promise.all(
      generate(preset.config, { schema }).map((file) =>
        writeFile(join(dir, file.path), file.content),
      ),
    );
  }),
);
console.log(PRESETS.map((p) => join(out, p.id)).join("\n"));
