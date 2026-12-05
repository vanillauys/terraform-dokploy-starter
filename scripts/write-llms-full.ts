import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import { Config } from "@/lib/config";
import { PRESETS } from "@/lib/presets";
import { encodeConfig } from "@/lib/url-state";

const out = process.argv[2];
if (!out) throw new Error("Usage: bun scripts/write-llms-full.ts <dist-dir>");

const base = await readFile("public/llms.txt", "utf8");
const presets = PRESETS.map((p) => {
  const c = encodeConfig(p.config);
  return `- \`${p.id}\` (${p.title}): ${p.description} Link: \`/${c === undefined ? "" : `?c=${c}`}\``;
});
const schema = JSON.stringify(z.toJSONSchema(Config, { io: "input" }), null, 2);

await writeFile(
  join(out, "llms-full.txt"),
  `${base}
## Preset links

${presets.join("\n")}

## Config JSON Schema

The schema of the decoded \`c\` value. Each field is optional and has a default.

\`\`\`json
${schema}
\`\`\`
`,
);
