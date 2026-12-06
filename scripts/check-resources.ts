import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";

import type { Config } from "@/lib/config";
import { generate, type Problem } from "@/lib/generator";
import { combinedExampleConfig, exampleConfig, RESOURCE_EXAMPLES } from "@/lib/resources/fixtures";
import { PROVIDER_ADDRESS, SchemaFile } from "@/lib/schema";

/**
 * Writes the files of each resource example and of the combined example, then runs
 * `terraform init`, `terraform validate`, and `terraform fmt -check` in each directory.
 */
const out = process.argv[2] ?? "";
if (out === "") throw new Error("Usage: bun scripts/check-resources.ts <out-dir>");

const started = performance.now();
const file = await readFile(
  new URL("../public/schemas/schema-v1.13.0.json", import.meta.url),
  "utf8",
);
const schema = SchemaFile.parse(JSON.parse(file)).provider_schemas[PROVIDER_ADDRESS];

const cases: [string, Config][] = RESOURCE_EXAMPLES.map((r) => {
  const config = exampleConfig(r.type);
  if (config === undefined) throw new Error(`No example config for ${r.type}`);
  return [r.type.replace(/^dokploy_/, ""), config];
});
cases.push(["combined", combinedExampleConfig()]);

await rm(out, { recursive: true, force: true });
const failures: string[] = [];
await Promise.all(
  cases.map(async ([name, config]) => {
    const problems: Problem[] = [];
    const files = generate(config, { schema, problems });
    for (const p of problems)
      failures.push(`${name}: ${p.path.join(".") || "(block)"}: ${p.message}`);
    const dir = join(out, name);
    await mkdir(dir, { recursive: true });
    await Promise.all(files.map((f) => writeFile(join(dir, f.path), f.content)));
  }),
);
if (failures.length > 0)
  throw new Error(`The generator reported problems:\n${failures.join("\n")}`);

const cacheDir = process.env.TF_PLUGIN_CACHE_DIR || resolve(".terraform-plugins");
const env = { ...process.env, TF_PLUGIN_CACHE_DIR: cacheDir };
await mkdir(cacheDir, { recursive: true });

async function run(dir: string, args: string[]): Promise<string | undefined> {
  const proc = Bun.spawn(["terraform", ...args, "-no-color"], {
    cwd: dir,
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return code === 0 ? undefined : `${dir}: terraform ${args.join(" ")}\n${stdout}${stderr}`;
}

async function check(name: string): Promise<string | undefined> {
  const dir = join(out, name);
  return (
    (await run(dir, ["init", "-backend=false", "-input=false"])) ??
    (await run(dir, ["validate"])) ??
    (await run(dir, ["fmt", "-check", "-diff"]))
  );
}

// The first init fills the plugin cache alone. The other directories get its lock file, so that
// their inits use the cache and do not write to it at the same time.
const [firstName = "", ...queue] = cases.map(([name]) => name);
const names = [firstName, ...queue];
const errors: string[] = [];
const first = await check(firstName);
if (first !== undefined) errors.push(first);
const lock = join(out, firstName, ".terraform.lock.hcl");
await Promise.all(queue.map((name) => copyFile(lock, join(out, name, ".terraform.lock.hcl"))));
const workers = Array.from({ length: Math.min(8, availableParallelism()) }, async () => {
  for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
    // oxlint-disable-next-line no-await-in-loop -- Each worker checks one directory at a time.
    const error = await check(name);
    if (error !== undefined) errors.push(error);
  }
});
await Promise.all(workers);

const seconds = ((performance.now() - started) / 1000).toFixed(1);
if (errors.length > 0) {
  console.error(errors.join("\n\n"));
  throw new Error(`${errors.length} of ${names.length} configs failed (${seconds} s).`);
}
console.log(`${names.length} configs passed terraform validate and fmt (${seconds} s).`);
