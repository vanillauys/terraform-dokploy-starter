import { strToU8, zipSync } from "fflate";

import type { GeneratedFile } from "@/lib/generator";

/** A fixed time keeps the archive the same for the same config. */
const MTIME = new Date("2026-01-01T00:00:00Z");

export function zipFiles(files: GeneratedFile[]): Uint8Array<ArrayBuffer> {
  const entries = Object.fromEntries(files.map((f) => [f.path, strToU8(f.content)]));
  return new Uint8Array(zipSync(entries, { level: 9, mtime: MTIME }));
}

export function zipName(project: string): string {
  return `${project}-terraform.zip`;
}
