import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import { Config } from "@/lib/config";
import { PRESETS } from "@/lib/presets";
import { resourceTypes } from "@/lib/resources/describe";
import { PROVIDER_ADDRESS, SchemaFile } from "@/lib/schema";
import { encodeConfig } from "@/lib/url-state";

const out = process.argv[2];
if (!out) throw new Error("Usage: bun scripts/write-llms-full.ts <dist-dir>");

const base = await readFile("public/llms.txt", "utf8");
const presets = PRESETS.map((p) => {
  const c = encodeConfig(p.config);
  return `- \`${p.id}\` (${p.title}): ${p.description} Link: \`/${c === undefined ? "" : `?c=${c}`}\``;
});
const schema = JSON.stringify(z.toJSONSchema(Config, { io: "input" }), null, 2);
const provider = SchemaFile.parse(
  JSON.parse(await readFile("public/schemas/schema-v1.13.0.json", "utf8")),
).provider_schemas[PROVIDER_ADDRESS];
const types = (mode: "resource" | "data") =>
  resourceTypes(provider, mode).map((t) => `- \`${t.type}\` (${t.category}): ${t.summary}`);
const resources = types("resource");
const dataSources = types("data");

await writeFile(
  join(out, "llms-full.txt"),
  `${base}
## Preset links

${presets.join("\n")}

## Resource types

The \`resources\` list can hold each of these ${resources.length} resource types.

${resources.join("\n")}

## Data sources

Set \`mode\` to \`"data"\` for one of these ${dataSources.length} data sources.

${dataSources.join("\n")}

## Config JSON Schema

The schema of the decoded \`c\` value. Each field is optional and has a default.

\`\`\`json
${schema}
\`\`\`
`,
);
