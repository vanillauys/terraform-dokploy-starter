import type { GeneratedFile } from "@/lib/generator";

export interface Summary {
  resources: number;
  dataSources: number;
  variables: number;
  secrets: number;
}

/** Counts what the generated files declare. It reads the output, so it cannot drift from the generator. */
export function summarize(files: GeneratedFile[]): Summary {
  const tf = files
    .filter((f) => f.path.endsWith(".tf"))
    .map((f) => f.content)
    .join("\n");
  const blocks = (kind: string) => tf.match(new RegExp(`^${kind} "`, "gm"))?.length ?? 0;
  const variables = [...tf.matchAll(/^variable "[^"]+" \{\n([^}]*)\}/gm)];
  return {
    resources: blocks("resource"),
    dataSources: blocks("data"),
    variables: variables.length,
    secrets: variables.filter((m) => /^\s*sensitive\s*=\s*true$/m.test(m[1] ?? "")).length,
  };
}

/** Returns the 1-based numbers of the lines in `next` that `previous` does not have. */
export function changedLines(previous: string | undefined, next: string): Set<number> {
  const out = new Set<number>();
  if (previous === undefined || previous === next) return out;
  const pool = new Map<string, number>();
  for (const line of previous.split("\n")) pool.set(line, (pool.get(line) ?? 0) + 1);
  const lines = next.split("\n");
  lines.forEach((line, i) => {
    const left = pool.get(line) ?? 0;
    if (left > 0) pool.set(line, left - 1);
    else if (line.trim() !== "") out.add(i + 1);
  });
  // A new preset changes most lines. A mark on each line tells the user nothing.
  return out.size > lines.length / 2 ? new Set() : out;
}

export function formatBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}
