import { Info } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { z } from "zod";

import { ElementTile, type TileKind } from "@/components/element-tile";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useReportFieldError } from "@/hooks/use-field-errors";
import { type AttributeRef, useAttributeHelp } from "@/hooks/use-provider-schema";
import { type Check, checkList, checkNumber, checkText } from "@/lib/validation";

/** Renders `code` spans of a provider description. */
export function Markdownish({ text }: { text: string }) {
  return text.split("`").map((part, i) =>
    // oxlint-disable-next-line react/no-array-index-key -- The parts of a fixed text never move.
    i % 2 === 1 ? <code key={i}>{part}</code> : part,
  );
}

/** The help button of a field. It shows the provider description of the matching attribute. */
export function HelpToggle({
  id,
  label,
  help,
  open,
  onOpenChange,
}: {
  id: string;
  label: string;
  help: string | null | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (help === null) return null;
  if (help === undefined) {
    return <Skeleton aria-hidden="true" className="size-6" data-testid={`${id}-help-loading`} />;
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={`Help: ${label}`}
      aria-expanded={open}
      aria-controls={`${id}-help`}
      onClick={() => onOpenChange(!open)}
      data-testid={`${id}-help-toggle`}
    >
      <Info aria-hidden="true" />
    </Button>
  );
}

interface FieldShellProps {
  id: string;
  label: string;
  help?: AttributeRef | undefined;
  description?: ReactNode;
  error?: string | undefined;
  children: (describedBy: string | undefined) => ReactNode;
  /** The id of the element that the label names. A group label has no `htmlFor`. */
  labelFor?: string | undefined;
}

/** The label, help, description, and error around one control. */
function FieldShell({
  id,
  label,
  help,
  description,
  error,
  children,
  labelFor = id,
}: FieldShellProps) {
  const text = useAttributeHelp(help);
  const [open, setOpen] = useState(false);
  const describedBy =
    [
      typeof text === "string" ? `${id}-help` : "",
      description ? `${id}-description` : "",
      error ? `${id}-error` : "",
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <Field data-invalid={error ? true : undefined}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <FieldLabel htmlFor={labelFor} id={`${id}-label`}>
          {label}
        </FieldLabel>
        <HelpToggle id={id} label={label} help={text} open={open} onOpenChange={setOpen} />
      </div>
      {children(describedBy)}
      {typeof text === "string" && (
        <FieldDescription id={`${id}-help`} hidden={!open}>
          <Markdownish text={text} />
        </FieldDescription>
      )}
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}

/**
 * Keeps the text that the user types, also while it is invalid. A valid value goes to `onChange`.
 * When the value changes from outside (a preset, a reset), the text follows it.
 */
function useDraft<T>(value: T, format: (value: T) => string, check: (text: string) => Check<T>) {
  const [text, setText] = useState(() => format(value));
  const [seen, setSeen] = useState(value);
  const [touched, setTouched] = useState(false);
  if (!Object.is(seen, value) && format(seen) !== format(value)) {
    setSeen(value);
    const current = check(text);
    if (!current.ok || format(current.value) !== format(value)) {
      setText(format(value));
      setTouched(false);
    }
  }
  const result = check(text);
  return {
    text,
    setText,
    touched,
    setTouched,
    result,
    error: !result.ok && touched ? result.message : undefined,
  };
}

interface TextFieldProps<T> {
  id: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  help?: AttributeRef | undefined;
  description?: ReactNode;
  placeholder?: string;
  inputMode?: "text" | "numeric" | "email" | "url";
  autoComplete?: string;
}

function DraftInput<T>({
  id,
  label,
  value,
  onChange,
  help,
  description,
  placeholder,
  inputMode = "text",
  autoComplete = "off",
  format,
  check,
}: TextFieldProps<T> & { format: (value: T) => string; check: (text: string) => Check<T> }) {
  const draft = useDraft(value, format, check);
  useReportFieldError(id, draft.error !== undefined);
  return (
    <FieldShell id={id} label={label} help={help} description={description} error={draft.error}>
      {(describedBy) => (
        <Input
          id={id}
          name={id}
          data-testid={id}
          value={draft.text}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete={autoComplete}
          spellCheck={false}
          aria-invalid={draft.error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => {
            const text = e.currentTarget.value;
            draft.setText(text);
            const result = check(text);
            if (result.ok) onChange(result.value);
          }}
          onBlur={() => draft.setTouched(true)}
        />
      )}
    </FieldShell>
  );
}

export function TextField({
  schema,
  format,
  ...props
}: TextFieldProps<string> & { schema: z.ZodType<string>; format: string }) {
  return (
    <DraftInput {...props} format={(v) => v} check={(text) => checkText(schema, text, format)} />
  );
}

export function NumberField({
  schema,
  ...props
}: TextFieldProps<number> & { schema: z.ZodType<number> }) {
  return (
    <DraftInput
      {...props}
      inputMode="numeric"
      format={(v) => String(v)}
      check={(text) => checkNumber(schema, text)}
    />
  );
}

export function ListField({
  schema,
  format,
  max,
  ...props
}: TextFieldProps<string[]> & { schema: z.ZodType<string>; format: string; max: number }) {
  return (
    <DraftInput
      {...props}
      format={(v) => v.join(", ")}
      check={(text) => checkList(schema, text, format, max)}
    />
  );
}

export function TextAreaField({
  id,
  label,
  value,
  onChange,
  help,
  description,
  schema,
}: Omit<TextFieldProps<string>, "placeholder" | "inputMode"> & { schema: z.ZodType<string> }) {
  const draft = useDraft(
    value,
    (v) => v,
    (text) => checkText(schema, text, "Check the text."),
  );
  useReportFieldError(id, draft.error !== undefined);
  return (
    <FieldShell id={id} label={label} help={help} description={description} error={draft.error}>
      {(describedBy) => (
        <Textarea
          id={id}
          name={id}
          data-testid={id}
          value={draft.text}
          rows={6}
          spellCheck={false}
          aria-invalid={draft.error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => {
            const text = e.currentTarget.value;
            draft.setText(text);
            const result = checkText(schema, text, "Check the text.");
            if (result.ok) onChange(result.value);
          }}
          onBlur={() => draft.setTouched(true)}
        />
      )}
    </FieldShell>
  );
}

export function SwitchField({
  id,
  label,
  checked,
  onChange,
  help,
  description,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  help?: AttributeRef | undefined;
  description?: ReactNode;
}) {
  const text = useAttributeHelp(help);
  const [open, setOpen] = useState(false);
  const describedBy =
    [typeof text === "string" ? `${id}-help` : "", description ? `${id}-description` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <Field orientation="horizontal">
      <Switch
        id={id}
        name={id}
        data-testid={id}
        checked={checked}
        onCheckedChange={(next) => onChange(next)}
        aria-describedby={describedBy}
        // A named label skips the label search that Base UI runs after each commit.
        aria-labelledby={`${id}-label`}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-h-6 items-center gap-1">
          <FieldLabel htmlFor={id} id={`${id}-label`}>
            {label}
          </FieldLabel>
          <HelpToggle id={id} label={label} help={text} open={open} onOpenChange={setOpen} />
        </div>
        {typeof text === "string" && (
          <FieldDescription id={`${id}-help`} hidden={!open}>
            <Markdownish text={text} />
          </FieldDescription>
        )}
        {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      </div>
    </Field>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  tile?: TileKind;
}

/** A single choice from a few options, with arrow-key navigation. */
export function ChoiceField<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  help,
  description,
}: {
  id: string;
  label: string;
  value: T;
  options: readonly Choice<T>[];
  onChange: (value: T) => void;
  help?: AttributeRef | undefined;
  description?: ReactNode;
}) {
  return (
    <FieldShell id={id} label={label} help={help} description={description} labelFor={undefined}>
      {(describedBy) => (
        <ToggleGroup
          id={id}
          data-testid={id}
          variant="segmented"
          spacing={0}
          value={[value]}
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy}
          onValueChange={(next) => {
            const picked = options.find((o) => o.value === next[0]);
            if (picked) onChange(picked.value);
          }}
          className="flex-wrap"
        >
          {options.map((o) => (
            <ToggleGroupItem
              key={o.value}
              value={o.value}
              data-testid={`${id}-${o.value}`}
              aria-label={o.label}
            >
              {o.tile && <ElementTile kind={o.tile} size="sm" />}
              {o.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
    </FieldShell>
  );
}

export function SelectField<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  help,
}: {
  id: string;
  label: string;
  value: T;
  options: readonly Choice<T>[];
  onChange: (value: T) => void;
  help?: AttributeRef | undefined;
}) {
  return (
    <FieldShell id={id} label={label} help={help}>
      {(describedBy) => (
        <Select
          items={options}
          value={value}
          onValueChange={(next) => {
            const picked = options.find((o) => o.value === next);
            if (picked) onChange(picked.value);
          }}
        >
          <SelectTrigger id={id} data-testid={id} aria-describedby={describedBy} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FieldShell>
  );
}
