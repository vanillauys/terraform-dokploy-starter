import { CircleAlert, Plus, Search } from "lucide-react";
import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from "react";

import { TextField } from "@/components/config-form/fields";
import {
  EmptyState,
  FormSection,
  ItemCard,
  type ItemActions,
} from "@/components/config-form/form-section";
import { type Update, useListActions } from "@/components/config-form/list";
import { FORMAT } from "@/components/config-form/messages";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { useOwnerProblems } from "@/hooks/use-problems";
import { useProviderSchema } from "@/hooks/use-provider-schema";
import type { Config } from "@/lib/config";
import { setAt } from "@/lib/resources/edit";
import { newResource } from "@/lib/resources/instantiate";
import {
  type AttrValue,
  ExtraResource,
  MAX_RESOURCES,
  type ResourceMode,
} from "@/lib/resources/model";
import { typeCategory, typeTitle } from "@/lib/resources/names";
import { isMissingRequired } from "@/lib/resources/render";

import { useResourceEnv } from "./env";
import { FormSkeleton } from "./form-skeleton";
import { SchemaForm } from "./resource-form";
import { ResourceIcon } from "./resource-icon";

const ResourcePicker = lazy(() =>
  import("./resource-picker").then((m) => ({ default: m.ResourcePicker })),
);

const NAME = ExtraResource.shape.name;

/** The types that most configs add first. Each one starts from its example. */
const SUGGESTED = [
  "dokploy_port",
  "dokploy_mount",
  "dokploy_redirect",
  "dokploy_schedule",
  "dokploy_registry",
  "dokploy_server",
];

/** A short text about the values of a resource for its card, for example `9100 · tcp · host`. */
const literal = (v: AttrValue) =>
  v.kind === "string" ? v.value.split("\n")[0] : v.kind === "number" ? String(v.value) : undefined;

function describeValues(r: ExtraResource): string {
  return Object.entries(r.attributes)
    .filter(([name]) => name !== "name")
    .flatMap(([, v]) => literal(v) ?? [])
    .filter((t) => t !== "")
    .slice(0, 3)
    .join(" · ");
}

/** The Resources part: any resource or data source of the provider, with a form from the schema. */
export const ResourcesSection = memo(function ResourcesSection({
  resources,
  update,
  getConfig,
  pickerRequest,
}: {
  resources: ExtraResource[];
  update: Update;
  getConfig: () => Config;
  /** A count that grows each time the page asks for the picker, for example with the R key. */
  pickerRequest: number;
}) {
  const schema = useProviderSchema();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerLoaded, setPickerLoaded] = useState(false);
  const [seenRequest, setSeenRequest] = useState(0);
  const focusAfter = useRef<string | undefined>(undefined);
  if (pickerRequest !== seenRequest) {
    setSeenRequest(pickerRequest);
    setPickerOpen(true);
    setPickerLoaded(true);
  }
  // The list focuses a new item before the dialog closes. Then the dialog does not call
  // finalFocus, so clear the old target each time the picker opens.
  useEffect(() => {
    if (pickerOpen) focusAfter.current = undefined;
  }, [pickerOpen]);

  const set = useCallback(
    (items: ExtraResource[]) => update((c) => ({ ...c, resources: items })),
    [update],
  );
  const list = useListActions({
    items: resources,
    set,
    prefix: "resources",
    kind: "resource",
    nameOf: (r) => r.name,
    rename: (r, name) => ({ ...r, name }),
    addButtonId: "resources-add",
    max: MAX_RESOURCES,
    copy: (r) => ({ ...r, key: newResource(getConfig(), r.type, "resource", false).key }),
  });

  const add = (type: string, mode: ResourceMode, fromExample: boolean) => {
    focusAfter.current = `resources-${resources.length}-name`;
    list.add(newResource(getConfig(), type, mode, fromExample));
    setPickerOpen(false);
  };
  const openPicker = () => {
    setPickerLoaded(true);
    setPickerOpen(true);
  };
  const finalFocus = () => {
    const id = focusAfter.current;
    focusAfter.current = undefined;
    // A shortcut opens the picker with no trigger, so Escape returns the focus to the add button.
    return document.getElementById(id ?? "resources-add") ?? true;
  };

  const addButton = (
    <Button
      id="resources-add"
      variant={resources.length === 0 ? "default" : "outline"}
      size="adaptive"
      disabled={list.full || schema.status !== "ready"}
      onClick={openPicker}
      aria-haspopup="dialog"
      aria-keyshortcuts="r"
      data-testid="resources-add"
    >
      <Search aria-hidden="true" data-icon="inline-start" />
      {resources.length === 0 ? "Browse all resources" : "Add a resource"}
      <Kbd aria-hidden="true">R</Kbd>
    </Button>
  );

  return (
    <FormSection
      id="resources"
      index={6}
      title="Resources"
      summary={
        resources.length === 0
          ? "Any resource or data source of the provider, beside the preset parts."
          : `${resources.length} of ${MAX_RESOURCES}. Link them to the preset parts and to each other.`
      }
      actions={resources.length > 0 ? addButton : undefined}
    >
      {schema.status === "error" ? (
        <p
          className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"
          data-testid="resources-schema-error"
        >
          The extra resources need the provider schema, and it did not load. Select “Try again” at
          the top of the page. The share link keeps your resources.
        </p>
      ) : null}
      {resources.length === 0 ? (
        <EmptyState actions={<>{addButton}</>}>
          Add any resource of the provider: a port, a mount, a cron schedule, a registry, or a
          server. The form comes from the provider schema, and each example is a working start.
        </EmptyState>
      ) : null}
      {resources.length === 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
            Start with one of these
          </h3>
          <ul
            className="grid gap-2 sm:grid-cols-2 @3xl/builder:grid-cols-3"
            aria-label="Suggested resources"
          >
            {SUGGESTED.map((type) => (
              <li key={type}>
                <button
                  type="button"
                  disabled={schema.status !== "ready"}
                  onClick={() => add(type, "resource", true)}
                  data-testid={`resources-suggest-${type.replace(/^dokploy_/, "")}`}
                  className="group/suggest flex min-h-14 w-full items-center gap-3 rounded-lg border bg-card p-2.5 text-left shadow-xs transition-all duration-200 outline-none hover:-translate-y-0.5 hover:border-ring hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <ResourceIcon type={type} category={typeCategory(type)} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-medium">{typeTitle(type)}</span>
                    <code className="truncate text-xs text-muted-foreground">{type}</code>
                  </span>
                  <Plus
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground transition-colors group-hover/suggest:text-primary"
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {resources.length > 0 && (
        <ul className="flex flex-col gap-3" aria-label="Resources">
          {resources.map((r, i) => (
            <ResourceItem
              key={r.key}
              resource={r}
              index={i}
              count={resources.length}
              canDuplicate={!list.full}
              defaultOpen={i === list.added || resources.length === 1}
              actions={list.actions}
              update={update}
            />
          ))}
        </ul>
      )}
      {pickerLoaded && schema.status === "ready" && (
        <Suspense fallback={null}>
          <ResourcePicker
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            schema={schema.schema}
            onPick={add}
            finalFocus={finalFocus}
          />
        </Suspense>
      )}
    </FormSection>
  );
});

const ResourceItem = memo(function ResourceItem({
  resource: r,
  index,
  count,
  canDuplicate,
  defaultOpen,
  actions,
  update,
}: {
  resource: ExtraResource;
  index: number;
  count: number;
  canDuplicate: boolean;
  defaultOpen: boolean;
  actions: ItemActions;
  update: Update;
}) {
  const id = `resources-${index}`;
  const key = r.key;
  const mode = r.mode ?? "resource";
  const problems = useOwnerProblems(`resource:${key}`);
  const env = useResourceEnv();
  const address = env.candidates.find((c) => c.key === `resource:${key}`)?.address;
  const errors = problems.filter((p) => p.severity === "error" && !isMissingRequired(p)).length;
  const missing = problems.filter(isMissingRequired).length;
  const title = typeTitle(r.type);
  const category = typeCategory(r.type);

  const change = useCallback(
    (next: (r: ExtraResource) => ExtraResource) =>
      update((c) => ({ ...c, resources: c.resources.map((x) => (x.key === key ? next(x) : x)) })),
    [key, update],
  );
  const onSet = useCallback(
    (path: readonly string[], v: AttrValue | undefined) =>
      change((x) => ({ ...x, attributes: setAt(x.attributes, path, v) })),
    [change],
  );

  return (
    <ItemCard
      id={id}
      icon={<ResourceIcon type={r.type} category={category} />}
      status={
        errors > 0 ? (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-destructive/10 px-1.5 text-xs text-destructive tabular-nums"
            data-testid={`${id}-problems-mark`}
          >
            <CircleAlert aria-hidden="true" className="size-3" />
            {errors}
            <span className="sr-only">{errors === 1 ? " problem" : " problems"}</span>
          </span>
        ) : missing > 0 ? (
          <span
            className="shrink-0 rounded-full bg-accent px-1.5 text-xs text-accent-foreground tabular-nums"
            data-testid={`${id}-missing-mark`}
          >
            {missing} to fill
          </span>
        ) : undefined
      }
      title={r.name}
      meta={
        <>
          {mode === "data" ? "Data source · " : ""}
          {title}
          {describeValues(r) === "" ? "" : ` · ${describeValues(r)}`}
        </>
      }
      kind={mode === "data" ? `${title} data source` : title}
      index={index}
      count={count}
      canDuplicate={canDuplicate}
      defaultOpen={defaultOpen}
      actions={actions}
    >
      <div className="flex min-w-0 flex-col gap-5 sm:col-span-2">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={`${id}-name`}
            label="Terraform name"
            value={r.name}
            onChange={(name) => change((x) => ({ ...x, name }))}
            schema={NAME}
            format={FORMAT.name}
            description={
              address === undefined ? undefined : (
                <>
                  Address <code data-testid={`${id}-address`}>{address}</code>
                </>
              )
            }
          />
          <div className="flex flex-col gap-1 self-start text-sm">
            <span className="flex min-h-6 items-center font-medium">
              {mode === "data" ? "Data source" : "Resource type"}
            </span>
            <code className="truncate text-sm" data-testid={`${id}-type`}>
              {mode === "data" ? `data.${r.type}` : r.type}
            </code>
          </div>
        </div>
        <Suspense fallback={<FormSkeleton />}>
          <SchemaForm
            prefix={`${id}-attr`}
            type={r.type}
            mode={mode}
            self={key}
            values={r.attributes}
            problems={problems}
            onSet={onSet}
          />
        </Suspense>
      </div>
    </ItemCard>
  );
});
