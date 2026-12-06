import { createContext, useContext } from "react";

import type { Problem } from "@/lib/generator";
import type { AttrValue } from "@/lib/resources/model";
import { isMissingRequired } from "@/lib/resources/render";

/** What each field of one schema form shares: the id prefix, the setter, and the problems. */
export interface FormScope {
  /** The start of each field id, for example `resources-0-attr` or `applications-0-extra`. */
  prefix: string;
  /** The block type, for example `dokploy_port`. */
  type: string;
  /** The key of the extra resource, so that a reference cannot point to its own block. */
  self: string | null;
  onSet: (path: readonly string[], value: AttrValue | undefined) => void;
  /** The problems of the block by the dotted attribute path. */
  problems: ReadonlyMap<string, readonly Problem[]>;
}

export const FormScopeContext = createContext<FormScope | null>(null);

export function useFormScope(): FormScope {
  const scope = useContext(FormScopeContext);
  if (scope === null) throw new Error("A schema field needs a FormScopeContext.");
  return scope;
}

/** The id of the field of an attribute path, for example `resources-0-attr-swarm-mode`. */
export function fieldId(prefix: string, at: string): string {
  return at === "" ? prefix : `${prefix}-${at.replaceAll(".", "-")}`;
}

/** Splits a dotted path. The path of the block itself is empty. */
export function split(at: string): string[] {
  return at === "" ? [] : at.split(".");
}

/** Groups problems by their dotted path. */
export function byPath(problems: readonly Problem[]): Map<string, Problem[]> {
  const out = new Map<string, Problem[]>();
  for (const p of problems) {
    const key = p.path.join(".");
    out.set(key, [...(out.get(key) ?? []), p]);
  }
  return out;
}

/**
 * The problems that a field shows. `deep` adds the problems of the paths below it, for a field
 * that edits a whole list or map. A missing required value is not in the list: the field marks
 * it in a calm way.
 */
export function problemsAt(scope: FormScope, at: string, deep: boolean): Problem[] {
  const out: Problem[] = [];
  for (const [key, list] of scope.problems) {
    if (key === at || (deep && key.startsWith(`${at}.`))) {
      out.push(...list.filter((p) => !isMissingRequired(p)));
    }
  }
  return out;
}

/** True when the generator reports that a required attribute has no value. */
export function missingAt(scope: FormScope, at: string): boolean {
  return scope.problems.get(at)?.some(isMissingRequired) ?? false;
}
