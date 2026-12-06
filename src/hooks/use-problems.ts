import { useSyncExternalStore } from "react";

import type { Problem, ProblemOwner } from "@/lib/generator";

/** A text that names the owner of a problem, for example `resource:r3` or `preset:application:0`. */
export function ownerKey(owner: ProblemOwner): string {
  switch (owner.kind) {
    case "config":
      return "config";
    case "resource":
      return `resource:${owner.key}`;
    case "preset": {
      const o = owner.object;
      return "index" in o ? `preset:${o.kind}:${o.index}` : `preset:${o.kind}`;
    }
  }
}

const NONE: readonly Problem[] = [];
let byOwner = new Map<string, readonly Problem[]>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Publishes the problems of the files. An owner whose problems did not change keeps the same array,
 * so that only the cards with new problems render again.
 */
export function publishProblems(problems: readonly Problem[]): void {
  const grouped = new Map<string, Problem[]>();
  for (const p of problems) {
    const key = ownerKey(p.owner);
    grouped.set(key, [...(grouped.get(key) ?? []), p]);
  }
  const next = new Map<string, readonly Problem[]>();
  let changed = grouped.size !== byOwner.size;
  for (const [key, list] of grouped) {
    const old = byOwner.get(key);
    if (old !== undefined && JSON.stringify(old) === JSON.stringify(list)) {
      next.set(key, old);
    } else {
      next.set(key, list);
      changed = true;
    }
  }
  if (!changed) return;
  byOwner = next;
  for (const listener of listeners) listener();
}

/** The problems of one owner. The array keeps its identity while the problems stay the same. */
export function useOwnerProblems(key: string): readonly Problem[] {
  return useSyncExternalStore(subscribe, () => byOwner.get(key) ?? NONE);
}
