import type { z } from "zod";

/** The result of a check of one text field. */
export type Check<T> = { ok: true; value: T } | { ok: false; message: string };

/** Gives a plain message for the first issue. `format` is the message for a pattern mismatch. */
function message(issue: z.core.$ZodIssue, format: string): string {
  switch (issue.code) {
    case "too_small":
      if (issue.origin === "string") {
        return Number(issue.minimum) <= 1
          ? "Enter a value."
          : `Use ${issue.minimum} characters or more.`;
      }
      if (issue.origin === "array") return "Add at least one value.";
      return `Use ${issue.minimum} or more.`;
    case "too_big":
      if (issue.origin === "string") return `Use ${issue.maximum} characters or fewer.`;
      if (issue.origin === "array") return `Use ${issue.maximum} values or fewer.`;
      return `Use ${issue.maximum} or less.`;
    case "invalid_type":
      return issue.expected === "number" ? "Enter a whole number." : format;
    default:
      return format;
  }
}

export function checkText<T>(schema: z.ZodType<T>, input: unknown, format: string): Check<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const issue = result.error.issues[0];
  return { ok: false, message: issue ? message(issue, format) : format };
}

export function checkNumber(schema: z.ZodType<number>, text: string): Check<number> {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: false, message: "Enter a number." };
  if (!/^\d+$/.test(trimmed)) return { ok: false, message: "Enter a whole number." };
  return checkText(schema, Number(trimmed), "Enter a whole number.");
}

/** Checks a comma-separated or line-separated list. Each value must pass the item schema. */
export function checkList(
  schema: z.ZodType<string>,
  text: string,
  format: string,
  max: number,
): Check<string[]> {
  const values = text
    .split(/[\n,]/)
    .map((v) => v.trim())
    .filter((v) => v !== "");
  if (values.length === 0) return { ok: false, message: "Add at least one value." };
  if (values.length > max) return { ok: false, message: `Use ${max} values or fewer.` };
  const bad = values.find((v) => !schema.safeParse(v).success);
  if (bad !== undefined) return { ok: false, message: `"${bad}": ${format}` };
  return { ok: true, value: values.map((v) => schema.parse(v)) };
}
