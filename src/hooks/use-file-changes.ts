import { useState } from "react";

import type { GeneratedFile } from "@/lib/generator";
import { changedLines } from "@/lib/summary";

export interface FileChanges {
  /** The changed lines of each file, for the marks in the code. */
  lines: ReadonlyMap<string, ReadonlySet<number>>;
  /** The paths of the files that the last change made or changed. */
  paths: ReadonlySet<string>;
}

const NONE: FileChanges = { lines: new Map(), paths: new Set() };

/**
 * Compares the files with the files before the last change. While `pending` is true, the page does
 * not show the files, so the first files after it are the new start and show no change.
 */
export function useFileChanges(files: GeneratedFile[], pending = false): FileChanges {
  const [state, setState] = useState({ files, changes: NONE, pending });
  if (state.pending !== pending || (pending && state.files !== files)) {
    setState({ files, changes: NONE, pending });
  } else if (state.files !== files) {
    const before = new Map(state.files.map((f) => [f.path, f.content]));
    const lines = new Map(
      files.map((f) => [f.path, changedLines(before.get(f.path) ?? "", f.content)]),
    );
    const paths = new Set(files.filter((f) => before.get(f.path) !== f.content).map((f) => f.path));
    setState({ files, changes: { lines, paths }, pending });
  }
  return state.changes;
}
