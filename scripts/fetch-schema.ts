import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { $ } from "bun";

const PROVIDER = "registry.terraform.io/vanillauys/dokploy";

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error("Usage: bun scripts/fetch-schema.ts <X.Y.Z>");
}

const dir = await mkdtemp(join(tmpdir(), "dokploy-schema-"));
try {
  await writeFile(
    join(dir, "versions.tf"),
    `terraform {
  required_providers {
    dokploy = {
      source  = "vanillauys/dokploy"
      version = "= ${version}"
    }
  }
}
`,
  );
  await $`terraform init -input=false -no-color`.cwd(dir).quiet();
  const schema = await $`terraform providers schema -json`.cwd(dir).json();
  const out = {
    format_version: schema.format_version,
    provider_schemas: { [PROVIDER]: schema.provider_schemas[PROVIDER] },
  };
  const path = `public/schemas/schema-v${version}.json`;
  await Bun.write(path, JSON.stringify(out));
  console.log(`${path}: ${Bun.file(path).size} bytes`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
