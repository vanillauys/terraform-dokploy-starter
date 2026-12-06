import { CircleAlert } from "lucide-react";
import { useMemo } from "react";

import { useProviderSchema } from "@/hooks/use-provider-schema";
import type { Problem } from "@/lib/generator";
import type { AttributeDescription } from "@/lib/resources/describe";
import type { AttrValue, Attributes, ResourceMode } from "@/lib/resources/model";
import { PRESET_MANAGED, type PresetObjectKind } from "@/lib/resources/preset-objects";

import { AttributeGroups, RulesNote } from "./attribute-form";
import { describeCached } from "./describe-cache";
import { byPath, type FormScope, FormScopeContext } from "./form-scope";
import { FormSkeleton } from "./form-skeleton";

/** The problems that no field shows: the ones of the whole block and of an unknown attribute. */
function strayProblems(
  problems: readonly Problem[],
  descs: readonly AttributeDescription[],
  ruleMessages: ReadonlySet<string>,
): Problem[] {
  const shown = new Set(descs.filter((d) => d.settable && !d.managed).map((d) => d.name));
  return problems.filter((p) => {
    const root = p.path[0];
    if (root === undefined) return !ruleMessages.has(p.message);
    return !shown.has(root);
  });
}

/**
 * The schema form of one block: the provider rules, the problems of the block, and the attribute
 * groups. A preset object passes `preset`, so that the form leaves out what the preset manages.
 */
export function SchemaForm({
  prefix,
  type,
  mode,
  preset,
  self,
  values,
  problems,
  onSet,
}: {
  prefix: string;
  type: string;
  mode: ResourceMode;
  preset?: PresetObjectKind;
  self: string | null;
  values: Attributes;
  problems: readonly Problem[];
  onSet: (path: readonly string[], value: AttrValue | undefined) => void;
}) {
  const state = useProviderSchema();
  const desc =
    state.status === "ready" ? describeCached(state.schema, type, mode, preset) : undefined;
  const scope = useMemo<FormScope>(
    () => ({ prefix, type, self, onSet, problems: byPath(problems) }),
    [prefix, type, self, onSet, problems],
  );
  if (state.status === "loading") return <FormSkeleton />;
  if (state.status === "error" || desc === undefined) {
    return (
      <p className="text-sm text-muted-foreground" data-testid={`${prefix}-unavailable`}>
        {state.status === "error"
          ? "The provider schema did not load, so the form cannot show the attributes. Try again at the top of the page."
          : `The provider has no ${mode === "data" ? "data source" : "resource type"} ${type}.`}
      </p>
    );
  }
  // The preset form owns some attributes, so a rule about them is not for "More settings".
  const managed = new Set(preset === undefined ? [] : PRESET_MANAGED[preset]);
  const rules = desc.rules.filter(
    (r) =>
      preset === undefined ||
      (r.kind !== "note" &&
        !("attributes" in r ? r.attributes : [r.attribute]).some((a) => managed.has(a))),
  );
  const ruleMessages = new Set(rules.map((r) => r.message));
  const broken = new Set(problems.filter((p) => p.path.length === 0).map((p) => p.message));
  const stray = strayProblems(problems, desc.attributes, ruleMessages);
  return (
    <FormScopeContext.Provider value={scope}>
      <div className="flex flex-col gap-5">
        <RulesNote id={prefix} rules={rules} broken={broken} />
        {stray.length > 0 && (
          <ul
            className="flex flex-col gap-1 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
            data-testid={`${prefix}-problems`}
          >
            {stray.map((p) => (
              <li key={`${p.path.join(".")}:${p.message}`} className="flex items-start gap-2">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>
                  {p.path.length > 0 && <code>{p.path.join(".")}</code>}
                  {p.path.length > 0 && ": "}
                  {p.message}
                </span>
              </li>
            ))}
          </ul>
        )}
        <AttributeGroups
          descs={desc.attributes}
          values={values}
          at=""
          top={preset === undefined}
          quiet={preset !== undefined}
        />
      </div>
    </FormScopeContext.Provider>
  );
}
