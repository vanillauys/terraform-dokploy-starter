import { ArrowDown, ArrowUp, ChevronDown, Info, Lock, Plus, Search, X } from "lucide-react";
import { memo, type ReactNode, useState } from "react";

import { focusLater } from "@/components/config-form/form-section";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Problem } from "@/lib/generator";
import type { AttributeDescription } from "@/lib/resources/describe";
import { type AttrValue, type Attributes, MAX_ITEMS } from "@/lib/resources/model";
import type { ValidatorRule } from "@/lib/resources/rules";
import { cn } from "@/lib/utils";

import { fieldId, problemsAt, split, useFormScope } from "./form-scope";
import {
  BoolChoice,
  EnumSelect,
  FieldFrame,
  humanize,
  isLongText,
  NumberInput,
  RefSelect,
  ScalarField,
  SecretField,
  SourceMenu,
  type Source,
} from "./value-fields";

const join = (at: string, name: string) => (at === "" ? name : `${at}.${name}`);

/** The value of a discriminator sibling, for example the `service_type` beside a `service_id`. */
function discriminatorOf(desc: AttributeDescription, values: Attributes): string | undefined {
  const name = desc.reference?.discriminator?.attribute;
  const v = name === undefined ? undefined : values[name];
  return v?.kind === "string" ? v.value : undefined;
}

/** True when a field needs the full width of the form grid. */
function wide(desc: AttributeDescription, value: AttrValue | undefined): boolean {
  return (
    desc.kind === "object" ||
    desc.kind === "objects" ||
    desc.kind === "list" ||
    desc.kind === "set" ||
    desc.kind === "map" ||
    value?.kind === "variable" ||
    isLongText(desc, value)
  );
}

/** One attribute of any kind. The path is dotted, so that the props stay equal between renders. */
export const AttributeField = memo(function AttributeField({
  desc,
  value,
  at,
  discriminator,
}: {
  desc: AttributeDescription;
  value: AttrValue | undefined;
  at: string;
  discriminator: string | undefined;
}) {
  let body: ReactNode;
  switch (desc.kind) {
    case "object":
      body = <ObjectField desc={desc} value={value} at={at} />;
      break;
    case "objects":
      body = <ObjectsField desc={desc} value={value} at={at} />;
      break;
    case "list":
    case "set":
      body = <ListField desc={desc} value={value} at={at} />;
      break;
    case "map":
      body = <MapField desc={desc} value={value} at={at} />;
      break;
    case "unsupported":
      body = <Unsupported desc={desc} at={at} />;
      break;
    default:
      body = desc.secret ? (
        <SecretField desc={desc} value={value} at={at} />
      ) : (
        <ScalarField desc={desc} value={value} at={at} discriminator={discriminator} />
      );
  }
  return <div className={cn("min-w-0", wide(desc, value) && "sm:col-span-2")}>{body}</div>;
});

function Unsupported({ desc, at }: { desc: AttributeDescription; at: string }) {
  const scope = useFormScope();
  return (
    <p
      className="text-sm text-muted-foreground"
      data-testid={`${fieldId(scope.prefix, at)}-unsupported`}
    >
      <code>{desc.name}</code>: the form cannot edit this type yet.
    </p>
  );
}

/**
 * The attributes of one block or nested object, in form order: the required ones and the common
 * ones first, then each other attribute that has a value. The rest waits behind "All attributes".
 * An attribute that the user sets stays in place until the list closes, so no field jumps.
 */
/** The most attributes of a nested block that shows them all, with no "All attributes" section. */
const SMALL_BLOCK = 6;

export function AttributeGroups({
  descs,
  values,
  at,
  top,
  quiet = false,
}: {
  descs: readonly AttributeDescription[];
  values: Attributes;
  at: string;
  /** The top level of a resource: the groups get headings. */
  top: boolean;
  /** Shows only the required attributes and the ones with a value, for the "More settings" of a preset. */
  quiet?: boolean;
}) {
  const settable = descs.filter((d) => d.settable && !d.managed);
  const [moreOpen, setMoreOpen] = useState(false);
  const [kept, setKept] = useState<ReadonlySet<string>>(
    () => new Set(settable.filter((d) => values[d.name] !== undefined).map((d) => d.name)),
  );
  const fresh = moreOpen
    ? []
    : settable.filter((d) => values[d.name] !== undefined && !kept.has(d.name)).map((d) => d.name);
  if (fresh.length > 0) setKept(new Set([...kept, ...fresh]));
  // A small nested block shows each attribute. A filter is more work than a short list.
  const small = !top && !quiet && settable.length <= SMALL_BLOCK;
  const isShown = (d: AttributeDescription) =>
    small ||
    d.group === "required" ||
    (d.group === "common" && !quiet) ||
    kept.has(d.name) ||
    fresh.includes(d.name);
  const required = settable.filter((d) => d.group === "required");
  const common = settable.filter((d) => d.group !== "required" && isShown(d));
  const rest = settable.filter((d) => !isShown(d));

  const field = (d: AttributeDescription) => (
    <AttributeField
      key={d.name}
      desc={d}
      value={values[d.name]}
      at={join(at, d.name)}
      discriminator={discriminatorOf(d, values)}
    />
  );

  return (
    <div className="flex flex-col gap-5">
      {required.length > 0 && (
        <Group title={top ? "Required" : undefined} count={required.length}>
          {required.map(field)}
        </Group>
      )}
      {common.length > 0 && (
        <Group
          title={top ? (required.length > 0 ? "Common" : "Attributes") : undefined}
          count={common.length}
        >
          {common.map(field)}
        </Group>
      )}
      {rest.length > 0 && (
        <MoreAttributes
          at={at}
          top={top || quiet}
          descs={rest}
          open={moreOpen}
          onOpenChange={(open) => {
            if (!open)
              setKept(
                new Set(settable.filter((d) => values[d.name] !== undefined).map((d) => d.name)),
              );
            setMoreOpen(open);
          }}
          render={field}
        />
      )}
      {settable.length === 0 && (
        <p className="text-sm text-muted-foreground">This block has no attribute to set here.</p>
      )}
    </div>
  );
}

function Group({
  title,
  count,
  children,
}: {
  title: string | undefined;
  count: number;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      {title !== undefined && (
        <h4 className="flex items-baseline gap-2 font-mono text-xs tracking-wide text-muted-foreground uppercase">
          {title}
          <span className="tabular-nums">{count}</span>
        </h4>
      )}
      <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">{children}</div>
    </div>
  );
}

/** The other attributes: collapsed, mounted on the first open, with a filter for a long list. */
function MoreAttributes({
  at,
  top,
  descs,
  open,
  onOpenChange,
  render,
}: {
  at: string;
  top: boolean;
  descs: readonly AttributeDescription[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  render: (d: AttributeDescription) => ReactNode;
}) {
  const scope = useFormScope();
  const id = `${fieldId(scope.prefix, at)}-more`;
  const [filter, setFilter] = useState("");
  const words = filter.trim().toLowerCase();
  const shown =
    words === ""
      ? descs
      : descs.filter((d) =>
          `${d.name} ${humanize(d.name)} ${d.description}`.toLowerCase().includes(words),
        );
  return (
    <div className={cn("flex flex-col gap-3", top && "border-t pt-4")}>
      <button
        type="button"
        id={id}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => onOpenChange(!open)}
        data-testid={id}
        className="group/more flex w-fit items-center gap-2 rounded-md py-1 text-sm font-medium outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
        />
        {top ? "All attributes" : "More attributes"}
        <span className="rounded-full bg-muted px-1.5 font-mono text-xs text-muted-foreground tabular-nums">
          {descs.length}
        </span>
      </button>
      {open && (
        <div
          id={`${id}-body`}
          className="flex motion-preset-fade flex-col gap-4 motion-duration-200"
        >
          {descs.length > 6 && (
            <div className="relative max-w-sm">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
              />
              <Input
                id={`${id}-filter`}
                name={`${id}-filter`}
                data-testid={`${id}-filter`}
                type="search"
                aria-label="Filter the attributes"
                placeholder={`Filter ${descs.length} attributes`}
                value={filter}
                autoComplete="off"
                variant="search"
                onChange={(e) => setFilter(e.currentTarget.value)}
              />
            </div>
          )}
          {shown.length === 0 ? (
            <output className="block text-sm text-muted-foreground">
              No attribute matches “{filter}”.
            </output>
          ) : (
            <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">{shown.map(render)}</div>
          )}
        </div>
      )}
    </div>
  );
}

/** The header of a nested group: the attribute name in HCL form, the help, and the actions. */
function NestedHeader({
  id,
  desc,
  suffix,
  actions,
}: {
  id: string;
  desc: AttributeDescription;
  suffix: string;
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-h-7 items-center gap-2">
        <span id={`${id}-label`} className="font-mono text-sm font-medium">
          {desc.name}
          <span className="text-muted-foreground">{suffix}</span>
        </span>
        <span className="sr-only">{humanize(desc.name)}</span>
        {desc.required && <span className="font-mono text-xs text-muted-foreground">required</span>}
        <span className="ml-auto flex items-center gap-0.5">
          {actions}
          {desc.description !== "" && (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Help: ${humanize(desc.name)}`}
              aria-expanded={open}
              aria-controls={`${id}-help`}
              onClick={() => setOpen(!open)}
              data-testid={`${id}-help-toggle`}
            >
              <Info aria-hidden="true" />
            </Button>
          )}
        </span>
      </div>
      {desc.description !== "" && (
        <p id={`${id}-help`} hidden={!open} className="text-sm text-muted-foreground">
          {desc.description}
        </p>
      )}
    </div>
  );
}

function GroupProblems({ id, problems }: { id: string; problems: readonly Problem[] }) {
  if (problems.length === 0) return null;
  return (
    <FieldError id={`${id}-error`} data-testid={`${id}-error`}>
      {problems.map((p) => p.message).join(" ")}
    </FieldError>
  );
}

/** A single nested object. An optional one can be added and removed. */
function ObjectField({
  desc,
  value,
  at,
}: {
  desc: AttributeDescription;
  value: AttrValue | undefined;
  at: string;
}) {
  const scope = useFormScope();
  const id = fieldId(scope.prefix, at);
  const path = split(at);
  const attributes = value?.kind === "object" ? value.attributes : undefined;
  if (attributes === undefined && !desc.required) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1" data-testid={`${id}-field`}>
        <Button
          id={`${id}-add`}
          variant="outline"
          size="sm"
          onClick={() => {
            scope.onSet(path, { kind: "object", attributes: {} });
            focusLater(`${id}-remove`);
          }}
          data-testid={`${id}-add`}
          aria-describedby={desc.description === "" ? undefined : `${id}-hint`}
        >
          <Plus aria-hidden="true" data-icon="inline-start" />
          <span className="font-mono">{desc.name}</span>
        </Button>
        {desc.description !== "" && (
          <span
            id={`${id}-hint`}
            className="line-clamp-1 min-w-0 flex-1 text-xs text-muted-foreground"
          >
            {desc.description.split("\n")[0]}
          </span>
        )}
      </div>
    );
  }
  return (
    <fieldset
      aria-labelledby={`${id}-label`}
      className="flex flex-col gap-3 rounded-lg border border-dashed bg-muted/30 p-3 sm:p-4"
      data-testid={`${id}-field`}
    >
      <NestedHeader
        id={id}
        desc={desc}
        suffix=" {"
        actions={
          !desc.required && (
            <Button
              id={`${id}-remove`}
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${desc.name}`}
              onClick={() => {
                scope.onSet(path, undefined);
                focusLater(`${id}-add`);
              }}
              data-testid={`${id}-remove`}
            >
              <X aria-hidden="true" />
            </Button>
          )
        }
      />
      <GroupProblems id={id} problems={problemsAt(scope, at, false)} />
      <AttributeGroups descs={desc.attributes} values={attributes ?? {}} at={at} top={false} />
      <span aria-hidden="true" className="font-mono text-sm text-muted-foreground">
        {"}"}
      </span>
    </fieldset>
  );
}

/** Up, down, and remove buttons for one row of a list. */
function RowActions({
  id,
  label,
  index,
  count,
  ordered,
  onMove,
  onRemove,
}: {
  id: string;
  label: string;
  index: number;
  count: number;
  ordered: boolean;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  return (
    <span className="flex shrink-0 items-center">
      {ordered && (
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Move ${label} up`}
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
            data-testid={`${id}-up`}
          >
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Move ${label} down`}
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
            data-testid={`${id}-down`}
          >
            <ArrowDown aria-hidden="true" />
          </Button>
        </>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Remove ${label}`}
        onClick={onRemove}
        data-testid={`${id}-remove`}
      >
        <X aria-hidden="true" />
      </Button>
    </span>
  );
}

function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  const [item] = out.splice(from, 1);
  if (item !== undefined) out.splice(to, 0, item);
  return out;
}

/** A list or a set of nested objects: one group for each item. */
function ObjectsField({
  desc,
  value,
  at,
}: {
  desc: AttributeDescription;
  value: AttrValue | undefined;
  at: string;
}) {
  const scope = useFormScope();
  const id = fieldId(scope.prefix, at);
  const path = split(at);
  const items = value?.kind === "objects" ? value.items : [];
  const max = Math.min(desc.maxItems ?? MAX_ITEMS, MAX_ITEMS);
  const setItems = (next: Attributes[]) =>
    scope.onSet(path, next.length === 0 ? undefined : { kind: "objects", items: next });
  return (
    <fieldset
      aria-labelledby={`${id}-label`}
      className="flex flex-col gap-3"
      data-testid={`${id}-field`}
    >
      <NestedHeader id={id} desc={desc} suffix={` = [${items.length}]`} />
      <GroupProblems id={id} problems={problemsAt(scope, at, false)} />
      {items.map((item, i) => {
        const itemId = `${id}-${i}`;
        return (
          <fieldset
            // oxlint-disable-next-line react/no-array-index-key -- A nested item has no id. The position is the identity.
            key={i}
            aria-labelledby={`${itemId}-label`}
            className="flex flex-col gap-3 rounded-lg border border-dashed bg-muted/30 p-3 sm:p-4"
            data-testid={`${itemId}-group`}
          >
            <div className="flex items-center gap-2">
              <span id={`${itemId}-label`} className="font-mono text-sm text-muted-foreground">
                {desc.name}[{i}]
                <span className="sr-only">
                  , item {i + 1} of {items.length}
                </span>
              </span>
              <span className="ml-auto">
                <RowActions
                  id={itemId}
                  label={`${desc.name} item ${i + 1}`}
                  index={i}
                  count={items.length}
                  ordered={desc.kind === "objects"}
                  onMove={(to) => {
                    setItems(moved(items, i, to));
                    focusLater(`${id}-${to}-${to < i ? "up" : "down"}`);
                  }}
                  onRemove={() => {
                    setItems(items.filter((_, j) => j !== i));
                    focusLater(`${id}-add`);
                  }}
                />
              </span>
            </div>
            <AttributeGroups descs={desc.attributes} values={item} at={`${at}.${i}`} top={false} />
          </fieldset>
        );
      })}
      <div className="flex items-center gap-3">
        <Button
          id={`${id}-add`}
          variant="outline"
          size="sm"
          disabled={items.length >= max}
          onClick={() => {
            setItems([...items, {}]);
            focusLater(`${id}-${items.length}-remove`);
          }}
          data-testid={`${id}-add`}
        >
          <Plus aria-hidden="true" data-icon="inline-start" />
          Add to <span className="font-mono">{desc.name}</span>
        </Button>
        {desc.minItems !== null && items.length < desc.minItems && (
          <span className="text-xs text-muted-foreground">Needs at least {desc.minItems}.</span>
        )}
      </div>
    </fieldset>
  );
}

/** A list or a set of strings, numbers, bools, or references. A list can be reordered. */
function ListField({
  desc,
  value,
  at,
}: {
  desc: AttributeDescription;
  value: AttrValue | undefined;
  at: string;
}) {
  const scope = useFormScope();
  const id = fieldId(scope.prefix, at);
  const path = split(at);
  const items = value?.kind === "list" ? value.items : [];
  const ordered = desc.kind === "list";
  const label = humanize(desc.name);
  const setItems = (next: AttrValue[]) =>
    scope.onSet(path, next.length === 0 ? undefined : { kind: "list", items: next });
  const setItem = (i: number, v: AttrValue) => setItems(items.map((old, j) => (j === i ? v : old)));
  const full = items.length >= MAX_ITEMS;
  const reference = desc.reference;
  const blank = (): AttrValue | undefined => {
    if (desc.element === "number") return { kind: "number", value: 0 };
    if (desc.element === "bool") return { kind: "bool", value: true };
    if (desc.enum !== null) return { kind: "string", value: desc.enum[0] ?? "" };
    return { kind: "string", value: "" };
  };
  return (
    <FieldFrame
      id={id}
      label={label}
      desc={desc}
      missing={false}
      problems={problemsAt(scope, at, true)}
      labelFor={undefined}
      note={value?.kind === "expr" ? <code>{value.value}</code> : undefined}
    >
      {(describedBy) => (
        <fieldset
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy}
          className="flex flex-col gap-2"
          data-testid={id}
        >
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground">Not set. The files leave it out.</p>
          )}
          {items.map((item, i) => {
            const rowId = `${id}-${i}`;
            const rowLabel = `${label} item ${i + 1}`;
            return (
              // oxlint-disable-next-line react/no-array-index-key -- A list item has no id. The position is the identity.
              <div key={i} className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  {item.kind === "ref" && reference ? (
                    <RefSelect
                      id={rowId}
                      reference={reference}
                      target={item.target}
                      discriminator={undefined}
                      describedBy={undefined}
                      invalid={false}
                      label={rowLabel}
                      onPick={(target) => setItem(i, { ...item, target })}
                    />
                  ) : (
                    <ListItemInput
                      id={rowId}
                      label={rowLabel}
                      desc={desc}
                      value={item}
                      onChange={(v) => setItem(i, v)}
                    />
                  )}
                </div>
                <RowActions
                  id={rowId}
                  label={rowLabel}
                  index={i}
                  count={items.length}
                  ordered={ordered}
                  onMove={(to) => {
                    setItems(moved(items, i, to));
                    focusLater(`${id}-${to}-${to < i ? "up" : "down"}`);
                  }}
                  onRemove={() => {
                    setItems(items.filter((_, j) => j !== i));
                    focusLater(items.length > 1 ? `${id}-${Math.max(0, i - 1)}` : `${id}-add`);
                  }}
                />
              </div>
            );
          })}
          <div className="flex flex-wrap items-center gap-2">
            {reference ? (
              <div className="w-full max-w-xs">
                <RefSelect
                  id={`${id}-add`}
                  reference={reference}
                  target={undefined}
                  discriminator={undefined}
                  describedBy={undefined}
                  invalid={false}
                  label={`Add a link to ${label}`}
                  placeholder="Add a link"
                  onPick={(target) => {
                    if (!full)
                      setItems([...items, { kind: "ref", target, attribute: reference.attribute }]);
                  }}
                />
              </div>
            ) : (
              <Button
                id={`${id}-add`}
                variant="outline"
                size="sm"
                disabled={full}
                onClick={() => {
                  const v = blank();
                  if (v === undefined) return;
                  setItems([...items, v]);
                  focusLater(`${id}-${items.length}`);
                }}
                data-testid={`${id}-add`}
              >
                <Plus aria-hidden="true" data-icon="inline-start" />
                Add an item
              </Button>
            )}
          </div>
        </fieldset>
      )}
    </FieldFrame>
  );
}

function ListItemInput({
  id,
  label,
  desc,
  value,
  onChange,
}: {
  id: string;
  label: string;
  desc: AttributeDescription;
  value: AttrValue;
  onChange: (value: AttrValue) => void;
}) {
  if (desc.element === "number") {
    return (
      <NumberInput
        id={id}
        label={label}
        value={value.kind === "number" ? value.value : undefined}
        describedBy={undefined}
        invalid={false}
        onChange={(n) => onChange({ kind: "number", value: n ?? 0 })}
      />
    );
  }
  if (desc.element === "bool") {
    return (
      <BoolChoice
        id={id}
        value={value.kind === "bool" ? value.value : undefined}
        required
        labelledBy={`${id}-label`}
        describedBy={undefined}
        onChange={(b) => onChange({ kind: "bool", value: b ?? true })}
      />
    );
  }
  if (desc.enum !== null) {
    return (
      <EnumSelect
        id={id}
        label={label}
        options={desc.enum}
        value={value.kind === "string" ? value.value : undefined}
        required
        describedBy={undefined}
        invalid={false}
        onChange={(s) => onChange({ kind: "string", value: s ?? "" })}
      />
    );
  }
  if (value.kind === "secret" || value.kind === "variable") {
    return (
      <p
        id={id}
        data-testid={id}
        className="flex h-8 items-center gap-2 text-sm text-muted-foreground"
      >
        <Lock aria-hidden="true" className="size-3.5" />
        {value.kind === "secret" ? "Sensitive variable" : "Input variable"}
      </p>
    );
  }
  return (
    <Input
      id={id}
      name={id}
      data-testid={id}
      aria-label={label}
      value={value.kind === "string" ? value.value : ""}
      spellCheck={false}
      autoComplete="off"
      variant="code"
      onChange={(e) => onChange({ kind: "string", value: e.currentTarget.value })}
    />
  );
}

const ENTRY_KEY = /^[^\r\n]{1,255}$/;

/** A map: key and value rows. A value can be a literal, a variable, or a secret. */
function MapField({
  desc,
  value,
  at,
}: {
  desc: AttributeDescription;
  value: AttrValue | undefined;
  at: string;
}) {
  const scope = useFormScope();
  const id = fieldId(scope.prefix, at);
  const path = split(at);
  const entries = value?.kind === "map" ? value.entries : [];
  const label = humanize(desc.name);
  const setEntries = (next: typeof entries) =>
    scope.onSet(path, next.length === 0 ? undefined : { kind: "map", entries: next });
  const newKey = () => {
    const keys = new Set(entries.map((e) => e.key));
    let key = "KEY";
    for (let n = 2; keys.has(key); n++) key = `KEY_${n}`;
    return key;
  };
  return (
    <FieldFrame
      id={id}
      label={label}
      desc={desc}
      missing={false}
      problems={problemsAt(scope, at, true)}
      labelFor={undefined}
    >
      {(describedBy) => (
        <fieldset
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy}
          className="flex flex-col gap-2"
          data-testid={id}
        >
          {entries.length === 0 && (
            <p className="text-sm text-muted-foreground">Not set. The files leave it out.</p>
          )}
          {entries.map((entry, i) => (
            <MapRow
              // oxlint-disable-next-line react/no-array-index-key -- A map entry has no id. The position is the identity.
              key={i}
              id={`${id}-${i}`}
              label={label}
              index={i}
              entry={entry}
              element={desc.element}
              onChange={(next) => setEntries(entries.map((old, j) => (j === i ? next : old)))}
              onRemove={() => {
                setEntries(entries.filter((_, j) => j !== i));
                focusLater(`${id}-add`);
              }}
            />
          ))}
          <div>
            <Button
              id={`${id}-add`}
              variant="outline"
              size="sm"
              disabled={entries.length >= MAX_ITEMS}
              onClick={() => {
                setEntries([...entries, { key: newKey(), value: { kind: "string", value: "" } }]);
                focusLater(`${id}-${entries.length}-key`);
              }}
              data-testid={`${id}-add`}
            >
              <Plus aria-hidden="true" data-icon="inline-start" />
              Add an entry
            </Button>
          </div>
        </fieldset>
      )}
    </FieldFrame>
  );
}

function MapRow({
  id,
  label,
  index,
  entry,
  element,
  onChange,
  onRemove,
}: {
  id: string;
  label: string;
  index: number;
  entry: { key: string; value: AttrValue };
  element: AttributeDescription["element"];
  onChange: (entry: { key: string; value: AttrValue }) => void;
  onRemove: () => void;
}) {
  const [key, setKey] = useState(entry.key);
  const [seen, setSeen] = useState(entry.key);
  if (seen !== entry.key) {
    setSeen(entry.key);
    setKey(entry.key);
  }
  const badKey = !ENTRY_KEY.test(key);
  const source: Source =
    entry.value.kind === "secret"
      ? "secret"
      : entry.value.kind === "variable"
        ? "variable"
        : "literal";
  const v = entry.value;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Input
        id={`${id}-key`}
        name={`${id}-key`}
        data-testid={`${id}-key`}
        aria-label={`${label} key ${index + 1}`}
        aria-invalid={badKey || undefined}
        value={key}
        spellCheck={false}
        autoComplete="off"
        variant="code"
        className="w-2/5"
        onChange={(e) => {
          const next = e.currentTarget.value;
          setKey(next);
          if (ENTRY_KEY.test(next)) onChange({ ...entry, key: next });
        }}
      />
      <div className="min-w-0 flex-1">
        {source === "literal" ? (
          element === "number" ? (
            <NumberInput
              id={`${id}-value`}
              label={`${label} value ${index + 1}`}
              value={v.kind === "number" ? v.value : undefined}
              describedBy={undefined}
              invalid={false}
              onChange={(n) => onChange({ ...entry, value: { kind: "number", value: n ?? 0 } })}
            />
          ) : (
            <Input
              id={`${id}-value`}
              name={`${id}-value`}
              data-testid={`${id}-value`}
              aria-label={`${label} value ${index + 1}`}
              value={v.kind === "string" ? v.value : ""}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) =>
                onChange({ ...entry, value: { kind: "string", value: e.currentTarget.value } })
              }
            />
          )
        ) : (
          <p
            id={`${id}-value`}
            data-testid={`${id}-value`}
            className="flex h-8 min-w-0 items-center gap-2 rounded-lg border border-dashed px-2.5 text-sm text-muted-foreground"
          >
            <Lock aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">
              {source === "secret" ? "Sensitive variable" : "Input variable"}
            </span>
          </p>
        )}
      </div>
      <span className="flex items-center">
        <SourceMenu
          id={`${id}-value`}
          label={`${label} value ${index + 1}`}
          value={source}
          options={["literal", "variable", "secret"]}
          onChange={(next) =>
            onChange({
              ...entry,
              value:
                next === "secret"
                  ? { kind: "secret" }
                  : next === "variable"
                    ? { kind: "variable" }
                    : element === "number"
                      ? { kind: "number", value: 0 }
                      : { kind: "string", value: "" },
            })
          }
        />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove ${label} entry ${entry.key}`}
          onClick={onRemove}
          data-testid={`${id}-remove`}
        >
          <X aria-hidden="true" />
        </Button>
      </span>
      {badKey && <p className="w-full text-sm text-destructive">Enter a key on one line.</p>}
    </div>
  );
}

/** The provider rules of a block as guidance. A rule that the block breaks shows as a problem. */
export function RulesNote({
  id,
  rules,
  broken,
}: {
  id: string;
  rules: readonly ValidatorRule[];
  broken: ReadonlySet<string>;
}) {
  if (rules.length === 0) return null;
  return (
    <div
      className="flex flex-col gap-1.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm"
      data-testid={`${id}-rules`}
    >
      <p className="flex items-center gap-1.5 font-medium">
        <Info aria-hidden="true" className="size-4 text-muted-foreground" />
        Provider rules
      </p>
      <ul className="flex flex-col gap-1 pl-5.5">
        {rules.map((r) => {
          const bad = broken.has(r.message);
          return (
            <li
              key={r.message}
              data-broken={bad || undefined}
              className={cn(bad ? "text-destructive" : "text-muted-foreground")}
            >
              {bad && <span className="sr-only">Broken: </span>}
              {r.message}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
