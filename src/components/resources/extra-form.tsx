import { useCallback } from "react";

import { useOwnerProblems } from "@/hooks/use-problems";
import { setAt } from "@/lib/resources/edit";
import type { AttrValue, Attributes } from "@/lib/resources/model";
import type { PresetObjectKind } from "@/lib/resources/preset-objects";

import { SchemaForm } from "./resource-form";

export type ExtraUpdate = (
  change: (extra: Attributes | undefined) => Attributes | undefined,
) => void;

/** The schema form of the extra attributes of one preset object. An empty map becomes absent. */
export function ExtraForm({
  prefix,
  owner,
  type,
  preset,
  value,
  update,
}: {
  prefix: string;
  /** The `ownerKey` of the problems, for example `preset:application:0`. */
  owner: string;
  type: string;
  preset: PresetObjectKind;
  value: Attributes | undefined;
  update: ExtraUpdate;
}) {
  const problems = useOwnerProblems(owner);
  const onSet = useCallback(
    (path: readonly string[], v: AttrValue | undefined) =>
      update((extra) => {
        const next = setAt(extra ?? {}, path, v);
        return Object.keys(next).length === 0 ? undefined : next;
      }),
    [update],
  );
  return (
    <SchemaForm
      prefix={prefix}
      type={type}
      mode="resource"
      preset={preset}
      self={null}
      values={value ?? {}}
      problems={problems}
      onSet={onSet}
    />
  );
}
