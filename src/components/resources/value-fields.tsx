import { Braces, Link2, Lock, Plus, Type, Unlink } from "lucide-react";
import { type ReactNode, useState } from "react";

import { HelpToggle, Markdownish } from "@/components/config-form/fields";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useReportFieldError } from "@/hooks/use-field-errors";
import type { Problem } from "@/lib/generator";
import {
  type AttributeDescription,
  type ReferenceSuggestion,
  typeTitle,
} from "@/lib/resources/describe";
import { newResource } from "@/lib/resources/instantiate";
import { type AttrValue, EXPRESSION, MAX_STRING, type RefTarget } from "@/lib/resources/model";
import { cn } from "@/lib/utils";

import { type RefCandidate, refText, useResourceEnv } from "./env";
import { fieldId, missingAt, problemsAt, split, useFormScope } from "./form-scope";

const ACRONYMS: Readonly<Record<string, string>> = {
  id: "ID",
  ids: "IDs",
  url: "URL",
  api: "API",
  ip: "IP",
  ssh: "SSH",
  http: "HTTP",
  https: "HTTPS",
  smtp: "SMTP",
  dns: "DNS",
  cpu: "CPU",
  tls: "TLS",
  ai: "AI",
  aws: "AWS",
  ipam: "IPAM",
  sqld: "sqld",
  grpc: "gRPC",
};

/** A label from an attribute name, for example `Published port` from `published_port`. */
export function humanize(name: string): string {
  const words = name.split("_").map((w) => ACRONYMS[w] ?? w);
  const first = words[0] ?? "";
  return [first.charAt(0).toUpperCase() + first.slice(1), ...words.slice(1)].join(" ");
}

/** The attributes that hold long text, so the form gives them a text area. */
const LONG_TEXT = new Set([
  "env",
  "compose_file",
  "content",
  "certificate_data",
  "command",
  "build_args",
  "dockerfile",
  "custom_entrypoint",
  "public_key",
  "script",
]);

export function isLongText(desc: AttributeDescription, value: AttrValue | undefined): boolean {
  return (
    desc.kind === "string" &&
    (LONG_TEXT.has(desc.name) || (value?.kind === "string" && value.value.includes("\n")))
  );
}

/** Where the value of a field comes from. */
export type Source = "literal" | "reference" | "variable" | "secret" | "expression";

const SOURCES: Record<Source, { label: string; hint: string; icon: typeof Type }> = {
  literal: { label: "Literal", hint: "Type the value here.", icon: Type },
  reference: { label: "Reference", hint: "Point to another block of the files.", icon: Link2 },
  variable: { label: "Variable", hint: "Ask for the value as an input variable.", icon: Braces },
  secret: { label: "Secret", hint: "Read it from a sensitive variable.", icon: Lock },
  expression: {
    label: "Expression",
    hint: "A Terraform traversal, for example var.x.",
    icon: Braces,
  },
};

/** The sources that a field offers. A secret attribute offers no choice. */
export function sourcesFor(desc: AttributeDescription, value: AttrValue | undefined): Source[] {
  const out: Source[] = desc.reference
    ? ["reference", "literal", "variable"]
    : ["literal", "variable"];
  if (desc.kind === "string" && !desc.reference) out.push("secret");
  if (value?.kind === "ref" && !out.includes("reference")) out.unshift("reference");
  if (value?.kind === "expr") out.push("expression");
  return out;
}

export function sourceOf(value: AttrValue | undefined, fallback: Source): Source {
  switch (value?.kind) {
    case "ref":
      return "reference";
    case "variable":
      return "variable";
    case "secret":
      return "secret";
    case "expr":
      return "expression";
    case undefined:
      return fallback;
    default:
      return "literal";
  }
}

/** The small control that picks the source of a value. */
export function SourceMenu({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: Source;
  options: readonly Source[];
  onChange: (source: Source) => void;
}) {
  const current = SOURCES[value];
  const Icon = current.icon;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            id={`${id}-source`}
            variant="ghost"
            size="xs"
            aria-label={`Value source of ${label}: ${current.label}`}
            data-testid={`${id}-source`}
            data-source={value}
          />
        }
      >
        <Icon aria-hidden="true" data-icon="inline-start" />
        <span className="text-muted-foreground">{current.label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Value source</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={value}
            onValueChange={(next) => {
              const picked = options.find((o) => o === next);
              if (picked) onChange(picked);
            }}
          >
            {options.map((o) => {
              const s = SOURCES[o];
              const ItemIcon = s.icon;
              return (
                <DropdownMenuRadioItem
                  key={o}
                  value={o}
                  closeOnClick
                  data-testid={`${id}-source-${o}`}
                >
                  <ItemIcon aria-hidden="true" />
                  <span className="flex flex-col">
                    <span>{s.label}</span>
                    <span className="text-xs text-muted-foreground">{s.hint}</span>
                  </span>
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The label row, help, notes, and problems around one control. */
export function FieldFrame({
  id,
  label,
  desc,
  missing,
  problems,
  note,
  source,
  labelFor = id,
  children,
}: {
  id: string;
  label: string;
  desc: AttributeDescription;
  missing: boolean;
  problems: readonly Problem[];
  note?: ReactNode;
  source?: ReactNode;
  /** The id of the control that the label names. A group has none. */
  labelFor?: string | undefined;
  children: (describedBy: string | undefined, invalid: boolean) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const help = desc.description === "" ? null : desc.description;
  const invalid = problems.some((p) => p.severity === "error");
  const describedBy =
    [
      help === null ? "" : `${id}-help`,
      note ? `${id}-note` : "",
      problems.length > 0 ? `${id}-error` : "",
      desc.required ? `${id}-required` : "",
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <Field data-invalid={invalid || undefined} data-testid={`${id}-field`}>
      <div className="flex min-h-6 items-center gap-1.5">
        <FieldLabel htmlFor={labelFor} id={`${id}-label`} className="min-w-0">
          <span className="truncate">{label}</span>
        </FieldLabel>
        {desc.required && (
          <span
            id={`${id}-required`}
            className={cn(
              "shrink-0 rounded-sm px-1 font-mono text-xs",
              missing ? "bg-accent text-accent-foreground" : "text-muted-foreground",
            )}
            data-missing={missing || undefined}
          >
            required
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-0.5">
          {source}
          <HelpToggle id={id} label={label} help={help} open={open} onOpenChange={setOpen} />
        </span>
      </div>
      {children(describedBy, invalid)}
      {help !== null && (
        <FieldDescription id={`${id}-help`} hidden={!open}>
          <Markdownish text={help} />
        </FieldDescription>
      )}
      {note && (
        <FieldDescription id={`${id}-note`} className="min-w-0 break-words">
          {note}
        </FieldDescription>
      )}
      {problems.length > 0 && (
        <FieldError id={`${id}-error`} data-testid={`${id}-error`}>
          {problems.map((p) => p.message).join(" ")}
        </FieldError>
      )}
    </Field>
  );
}

/** A number input that keeps the text while it is not a number. */
export function NumberInput({
  id,
  value,
  onChange,
  describedBy,
  invalid,
  label,
}: {
  id: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  describedBy: string | undefined;
  invalid: boolean;
  label?: string;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (Number(text) !== value) setText(value === undefined ? "" : String(value));
  }
  const bad = text.trim() !== "" && !Number.isFinite(Number(text));
  useReportFieldError(id, bad);
  return (
    <>
      <Input
        id={id}
        name={id}
        data-testid={id}
        value={text}
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={bad || invalid || undefined}
        aria-describedby={
          [describedBy, bad ? `${id}-nan` : ""].filter(Boolean).join(" ") || undefined
        }
        onChange={(e) => {
          const next = e.currentTarget.value;
          setText(next);
          if (next.trim() === "") onChange(undefined);
          else if (Number.isFinite(Number(next))) onChange(Number(next));
        }}
      />
      {bad && (
        <p id={`${id}-nan`} className="text-sm text-destructive">
          Enter a number, for example 8080.
        </p>
      )}
    </>
  );
}

/** A choice of true, false, and (for an optional attribute) not set. */
export function BoolChoice({
  id,
  value,
  required,
  labelledBy,
  describedBy,
  onChange,
}: {
  id: string;
  value: boolean | undefined;
  required: boolean;
  labelledBy: string;
  describedBy: string | undefined;
  onChange: (value: boolean | undefined) => void;
}) {
  const current = value === undefined ? "unset" : String(value);
  const options = required ? ["true", "false"] : ["unset", "true", "false"];
  return (
    <ToggleGroup
      id={id}
      data-testid={id}
      data-value={current}
      variant="segmented"
      spacing={0}
      value={value === undefined && required ? [] : [current]}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onValueChange={(next) => {
        const v = next[0];
        if (v === undefined) return;
        onChange(v === "unset" ? undefined : v === "true");
      }}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o}
          value={o}
          data-testid={`${id}-${o}`}
          aria-label={o === "unset" ? "Not set" : o}
        >
          {o === "unset" ? "Not set" : <span className="font-mono">{o}</span>}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

const UNSET = "__unset";

/** A select over the allowed values of an attribute. */
export function EnumSelect({
  id,
  options,
  value,
  required,
  describedBy,
  invalid,
  label,
  onChange,
}: {
  id: string;
  options: readonly string[];
  value: string | undefined;
  required: boolean;
  describedBy: string | undefined;
  invalid: boolean;
  label?: string;
  onChange: (value: string | undefined) => void;
}) {
  const items = [
    ...(required ? [] : [{ value: UNSET, label: "Not set" }]),
    ...options.map((o) => ({ value: o, label: o })),
    ...(value !== undefined && !options.includes(value) ? [{ value, label: value }] : []),
  ];
  return (
    <Select
      items={items}
      value={value ?? (required ? null : UNSET)}
      onValueChange={(next) => {
        const picked = items.find((i) => i.value === next);
        if (picked) onChange(picked.value === UNSET ? undefined : picked.value);
      }}
    >
      <SelectTrigger
        id={id}
        data-testid={id}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="w-full"
      >
        <SelectValue placeholder="Pick a value" />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.value === UNSET ? i.label : <span className="font-mono">{i.label}</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Filters the candidates of a reference: the right types, the discriminator, and not the block itself. */
export function candidatesFor(
  all: readonly RefCandidate[],
  reference: ReferenceSuggestion,
  discriminator: string | undefined,
  self: string | null,
): RefCandidate[] {
  const narrowed =
    reference.discriminator && discriminator !== undefined
      ? reference.discriminator.types[discriminator]
      : undefined;
  return all.filter(
    (c) =>
      reference.types.includes(c.type) &&
      (narrowed === undefined || c.type === narrowed) &&
      !(self !== null && c.target.kind === "resource" && c.target.key === self),
  );
}

const CREATE = "create:";

/**
 * Picks the target of a reference among the blocks of the config, or makes a new resource of a
 * fitting type. A target that is gone shows as a dangling reference with a way to fix it.
 */
export function RefSelect({
  id,
  reference,
  target,
  discriminator,
  describedBy,
  invalid,
  label,
  placeholder = "Pick a block",
  onPick,
}: {
  id: string;
  reference: ReferenceSuggestion;
  target: RefTarget | undefined;
  discriminator: string | undefined;
  describedBy: string | undefined;
  invalid: boolean;
  label?: string;
  placeholder?: string;
  onPick: (target: RefTarget) => void;
}) {
  const env = useResourceEnv();
  const scope = useFormScope();
  const options = candidatesFor(env.candidates, reference, discriminator, scope.self);
  const creatable = reference.types.filter((t) => !t.startsWith("data.")).slice(0, 3);
  const current =
    target === undefined ? undefined : options.find((o) => sameTarget(o.target, target));
  const presets = options.filter((o) => o.target.kind !== "resource");
  const extras = options.filter((o) => o.target.kind === "resource");
  const items = [
    ...options.map((o) => ({ value: o.key, label: o.label })),
    ...creatable.map((t) => ({ value: `${CREATE}${t}`, label: `New ${typeTitle(t)}` })),
  ];
  const group = (title: string, list: RefCandidate[]) =>
    list.length > 0 && (
      <SelectGroup>
        <SelectLabel>{title}</SelectLabel>
        {list.map((o) => (
          <SelectItem key={o.key} value={o.key} data-testid={`${id}-option-${o.key}`}>
            <span className="flex min-w-0 flex-col">
              <span className="truncate">{o.label}</span>
              <span className="truncate text-xs text-muted-foreground">{o.kind}</span>
            </span>
          </SelectItem>
        ))}
      </SelectGroup>
    );
  return (
    <Select
      items={items}
      value={current?.key ?? null}
      onValueChange={(next) => {
        if (typeof next !== "string") return;
        if (next.startsWith(CREATE)) {
          const config = env.getConfig();
          if (config === undefined) return;
          const made = newResource(config, next.slice(CREATE.length), "resource", true);
          env.add(made);
          onPick({ kind: "resource", key: made.key });
          return;
        }
        const picked = options.find((o) => o.key === next);
        if (picked) onPick(picked.target);
      }}
    >
      <SelectTrigger
        id={id}
        data-testid={id}
        data-target={current?.key}
        data-dangling={(target !== undefined && current === undefined) || undefined}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={invalid || (target !== undefined && current === undefined) || undefined}
        className="w-full"
      >
        <Link2 aria-hidden="true" className="text-muted-foreground" />
        <SelectValue
          placeholder={target === undefined ? placeholder : "The target is gone. Pick another."}
        />
      </SelectTrigger>
      <SelectContent className="min-w-64">
        {options.length === 0 && (
          <p className="px-2 py-1.5 text-sm text-muted-foreground">
            The config has no block that fits yet.
          </p>
        )}
        {group("In the preset parts", presets)}
        {group("Resources", extras)}
        {creatable.length > 0 && (
          <>
            {options.length > 0 && <SelectSeparator />}
            <SelectGroup>
              <SelectLabel>Make one</SelectLabel>
              {creatable.map((t) => (
                <SelectItem
                  key={t}
                  value={`${CREATE}${t}`}
                  data-testid={`${id}-create-${t.replace(/^dokploy_/, "")}`}
                >
                  <Plus aria-hidden="true" />
                  New {typeTitle(t)}
                </SelectItem>
              ))}
            </SelectGroup>
          </>
        )}
      </SelectContent>
    </Select>
  );
}

function sameTarget(a: RefTarget, b: RefTarget): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The resolved traversal of a reference, as helper text. */
export function useRefNote(value: AttrValue | undefined): ReactNode {
  const env = useResourceEnv();
  if (value?.kind !== "ref") return undefined;
  const found = env.candidates.find((c) => sameTarget(c.target, value.target));
  if (found === undefined) return undefined;
  return (
    <>
      Writes{" "}
      <code data-testid="ref-text">{refText(found.address, value.target, value.attribute)}</code>
    </>
  );
}

/** The description and the example of an input variable. */
function VariableEditor({
  id,
  value,
  onChange,
}: {
  id: string;
  value: Extract<AttrValue, { kind: "variable" }>;
  onChange: (value: AttrValue) => void;
}) {
  const set = (key: "description" | "example", text: string) => {
    const clean = text.replaceAll(/[\r\n]/g, "");
    const other = key === "description" ? "example" : "description";
    const kept = value[other];
    onChange({
      kind: "variable",
      ...(kept === undefined ? {} : { [other]: kept }),
      ...(clean === "" ? {} : { [key]: clean }),
    });
  };
  return (
    <div className="grid gap-2 rounded-lg border border-dashed p-2.5 sm:grid-cols-2">
      <Input
        id={`${id}-description`}
        name={`${id}-description`}
        data-testid={`${id}-description`}
        aria-label="Variable description"
        placeholder="Description (optional)"
        maxLength={255}
        value={value.description ?? ""}
        onChange={(e) => set("description", e.currentTarget.value)}
      />
      <Input
        id={`${id}-example`}
        name={`${id}-example`}
        data-testid={`${id}-example`}
        aria-label="Example value"
        placeholder="Example for terraform.tfvars"
        maxLength={1000}
        value={value.example ?? ""}
        onChange={(e) => set("example", e.currentTarget.value)}
      />
    </div>
  );
}

/** An expression input: a traversal that the files must declare. */
function ExpressionInput({
  id,
  value,
  describedBy,
  onChange,
}: {
  id: string;
  value: string;
  describedBy: string | undefined;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const bad = !EXPRESSION.test(text);
  useReportFieldError(id, bad);
  return (
    <Input
      id={id}
      name={id}
      data-testid={id}
      value={text}
      variant="code"
      spellCheck={false}
      aria-invalid={bad || undefined}
      aria-describedby={describedBy}
      onChange={(e) => {
        const next = e.currentTarget.value;
        setText(next);
        if (EXPRESSION.test(next)) onChange(next);
      }}
    />
  );
}

/** One string, number, bool, or enum attribute, with its value source. */
export function ScalarField({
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
  const scope = useFormScope();
  const id = fieldId(scope.prefix, at);
  const path = split(at);
  const label = humanize(desc.name);
  const options = sourcesFor(desc, value);
  const [pending, setPending] = useState<Source | undefined>(undefined);
  const source = sourceOf(value, pending ?? options[0] ?? "literal");
  const refNote = useRefNote(value);
  const env = useResourceEnv();
  const set = (v: AttrValue | undefined) => scope.onSet(path, v);

  const changeSource = (next: Source) => {
    setPending(next);
    if (next === "variable") set({ kind: "variable" });
    else if (next === "secret") set({ kind: "secret" });
    else set(undefined);
  };

  // A reference that the schema does not suggest, such as `volume_name` of a mount, can point to
  // any block that has the attribute. The picker lists the blocks of the type of its target.
  const loose: ReferenceSuggestion | undefined =
    desc.reference === null && value?.kind === "ref"
      ? {
          types: env.candidates
            .filter((c) => sameTarget(c.target, value.target))
            .map((c) => c.type),
          attribute: value.attribute,
          presets: [],
        }
      : undefined;
  const reference = desc.reference ?? loose;

  const pick = (target: RefTarget) => {
    set({ kind: "ref", target, attribute: reference?.attribute ?? "id" });
    // A sibling such as `service_type` names the type of the target, so it follows the pick.
    const d = desc.reference?.discriminator;
    const type = env.candidates.find((c) => sameTarget(c.target, target))?.type;
    const key = Object.entries(d?.types ?? {}).find(([, t]) => t === type)?.[0];
    if (d !== undefined && key !== undefined && key !== discriminator) {
      scope.onSet([...path.slice(0, -1), d.attribute], { kind: "string", value: key });
    }
  };

  return (
    <FieldFrame
      id={id}
      label={label}
      desc={desc}
      missing={missingAt(scope, at)}
      problems={problemsAt(scope, at, false)}
      note={
        source === "reference"
          ? refNote
          : source === "variable"
            ? "The files add an input variable. Set its value in terraform.tfvars."
            : source === "secret"
              ? "The value comes from a sensitive variable. It never enters the link."
              : undefined
      }
      labelFor={desc.kind === "bool" && source === "literal" ? undefined : id}
      source={
        options.length > 1 ? (
          <SourceMenu
            id={id}
            label={label}
            value={source}
            options={options}
            onChange={changeSource}
          />
        ) : undefined
      }
    >
      {(describedBy, invalid) => {
        switch (source) {
          case "reference":
            return reference ? (
              <ReferenceControl
                id={id}
                reference={reference}
                value={value}
                discriminator={discriminator}
                describedBy={describedBy}
                invalid={invalid}
                onPick={pick}
                onClear={() => set(undefined)}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {value?.kind === "ref" ? `${value.attribute} of another block` : ""}
              </p>
            );
          case "variable":
            return value?.kind === "variable" ? (
              <VariableEditor id={id} value={value} onChange={set} />
            ) : null;
          case "secret":
            return (
              <p
                id={id}
                data-testid={id}
                className="flex h-8 items-center gap-2 rounded-lg border border-dashed px-2.5 text-sm text-muted-foreground"
              >
                <Lock aria-hidden="true" className="size-3.5" />
                Sensitive variable
              </p>
            );
          case "expression":
            return value?.kind === "expr" ? (
              <ExpressionInput
                id={id}
                value={value.value}
                describedBy={describedBy}
                onChange={(text) => set({ kind: "expr", value: text })}
              />
            ) : null;
          case "literal":
            return (
              <LiteralControl
                id={id}
                desc={desc}
                value={value}
                describedBy={describedBy}
                invalid={invalid}
                onChange={set}
              />
            );
        }
      }}
    </FieldFrame>
  );
}

/** The reference picker of a field, with a clear button for a dangling target. */
function ReferenceControl({
  id,
  reference,
  value,
  discriminator,
  describedBy,
  invalid,
  onPick,
  onClear,
}: {
  id: string;
  reference: ReferenceSuggestion;
  value: AttrValue | undefined;
  discriminator: string | undefined;
  describedBy: string | undefined;
  invalid: boolean;
  onPick: (target: RefTarget) => void;
  onClear: () => void;
}) {
  const target = value?.kind === "ref" ? value.target : undefined;
  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
        <RefSelect
          id={id}
          reference={reference}
          target={target}
          discriminator={discriminator}
          describedBy={describedBy}
          invalid={invalid}
          onPick={onPick}
        />
      </div>
      {target !== undefined && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Clear the reference"
          onClick={onClear}
          data-testid={`${id}-clear`}
        >
          <Unlink aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

/** The literal input of a string, number, bool, or enum. Clearing it unsets the attribute. */
function LiteralControl({
  id,
  desc,
  value,
  describedBy,
  invalid,
  onChange,
}: {
  id: string;
  desc: AttributeDescription;
  value: AttrValue | undefined;
  describedBy: string | undefined;
  invalid: boolean;
  onChange: (value: AttrValue | undefined) => void;
}) {
  if (desc.kind === "bool") {
    return (
      <BoolChoice
        id={id}
        value={value?.kind === "bool" ? value.value : undefined}
        required={desc.required}
        labelledBy={`${id}-label`}
        describedBy={describedBy}
        onChange={(b) => onChange(b === undefined ? undefined : { kind: "bool", value: b })}
      />
    );
  }
  if (desc.kind === "number") {
    return (
      <NumberInput
        id={id}
        value={value?.kind === "number" ? value.value : undefined}
        describedBy={describedBy}
        invalid={invalid}
        onChange={(n) => onChange(n === undefined ? undefined : { kind: "number", value: n })}
      />
    );
  }
  const text = value?.kind === "string" ? value.value : "";
  if (desc.enum !== null) {
    return (
      <EnumSelect
        id={id}
        options={desc.enum}
        value={value?.kind === "string" ? value.value : undefined}
        required={desc.required}
        describedBy={describedBy}
        invalid={invalid}
        onChange={(s) => onChange(s === undefined ? undefined : { kind: "string", value: s })}
      />
    );
  }
  const props = {
    id,
    name: id,
    "data-testid": id,
    value: text,
    spellCheck: false,
    autoComplete: "off",
    maxLength: MAX_STRING,
    "aria-invalid": invalid || undefined,
    "aria-describedby": describedBy,
  };
  const change = (next: string) =>
    onChange(next === "" ? undefined : { kind: "string", value: next });
  return isLongText(desc, value) ? (
    <Textarea
      {...props}
      rows={Math.min(12, Math.max(3, text.split("\n").length + 1))}
      variant="code"
      onChange={(e) => change(e.currentTarget.value)}
    />
  ) : (
    <Input {...props} onChange={(e) => change(e.currentTarget.value)} />
  );
}

/** A secret attribute: the value always comes from a sensitive variable. */
export function SecretField({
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
  const on = value?.kind === "secret";
  return (
    <FieldFrame
      id={id}
      label={humanize(desc.name)}
      desc={desc}
      missing={missingAt(scope, at)}
      problems={problemsAt(scope, at, false)}
      note={
        desc.secret === "write-only"
          ? "The value comes from a sensitive, ephemeral variable. It never enters the link or the state."
          : "The value comes from a sensitive variable. It never enters the link. Terraform keeps it in the state."
      }
    >
      {(describedBy) => (
        <div className="flex h-8 items-center gap-2.5 rounded-lg border border-dashed px-2.5">
          <Lock
            aria-hidden="true"
            className={cn("size-3.5", on ? "text-primary" : "text-muted-foreground")}
          />
          <Switch
            id={id}
            name={id}
            data-testid={id}
            checked={on}
            aria-labelledby={`${id}-label`}
            aria-describedby={describedBy}
            onCheckedChange={(next) =>
              scope.onSet(split(at), next ? { kind: "secret" } : undefined)
            }
          />
          <span className="text-sm text-muted-foreground" aria-hidden="true">
            {on ? "Set from a secret variable" : "Not set"}
          </span>
        </div>
      )}
    </FieldFrame>
  );
}
