export type Expr =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "bool"; value: boolean }
  | { kind: "null" }
  | { kind: "ref"; path: string }
  | { kind: "heredoc"; value: string }
  | { kind: "list"; items: Expr[] }
  | { kind: "object"; body: ObjectItem[] };

export type Attribute = { kind: "attribute"; name: string; value: Expr };
export type Comment = { kind: "comment"; text: string };
export type Blank = { kind: "blank" };
export type Block = { kind: "block"; type: string; labels: string[]; body: BodyItem[] };

export type ObjectItem = Attribute | Comment | Blank;
export type BodyItem = Attribute | Block | Comment | Blank;

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const REFERENCE = /^[A-Za-z_][A-Za-z0-9_-]*(\.[A-Za-z_][A-Za-z0-9_-]*|\[\d+\])*$/;

export const str = (value: string): Expr => ({ kind: "string", value });
export const bool = (value: boolean): Expr => ({ kind: "bool", value });
export const nul = (): Expr => ({ kind: "null" });
export const list = (items: Expr[]): Expr => ({ kind: "list", items });
export const object = (body: ObjectItem[]): Expr => ({ kind: "object", body });
export const comment = (text: string): Comment => ({ kind: "comment", text });
export const blank = (): Blank => ({ kind: "blank" });

export function num(value: number): Expr {
  if (!Number.isFinite(value)) throw new Error(`Not a finite number: ${value}`);
  return { kind: "number", value };
}

export function ref(path: string): Expr {
  if (!REFERENCE.test(path)) throw new Error(`Not a reference: ${path}`);
  return { kind: "ref", path };
}

export function heredoc(value: string): Expr {
  return { kind: "heredoc", value: value.endsWith("\n") ? value : `${value}\n` };
}

/** An attribute in a block body or an object. A name that is not an identifier prints as a quoted object key. */
export const attr = (name: string, value: Expr): Attribute => ({ kind: "attribute", name, value });

export function block(type: string, labels: string[], body: BodyItem[]): Block {
  if (!IDENTIFIER.test(type)) throw new Error(`Not a block type: ${type}`);
  return { kind: "block", type, labels, body };
}

/** Converts free text to a valid Terraform name: lower case, `_` separators, no leading digit. */
export function toIdentifier(text: string, fallback: string): string {
  const id = text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (id === "") return fallback;
  return /^[0-9]/.test(id) ? `${fallback}_${id}` : id;
}

function escapeTemplate(text: string): string {
  return text.replace(/([$%])\{/g, (_, sign: string) => `${sign}${sign}{`);
}

const ESCAPES: Record<string, string> = {
  "\\": "\\\\",
  '"': '\\"',
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
};

function escape(text: string): string {
  let out = "";
  for (const c of text) {
    const code = c.charCodeAt(0);
    out +=
      ESCAPES[c] ?? (code < 0x20 || code === 0x7f ? `\\u${code.toString(16).padStart(4, "0")}` : c);
  }
  return out;
}

export function quote(text: string): string {
  return `"${escapeTemplate(escape(text))}"`;
}

const pad = (depth: number) => "  ".repeat(depth);

function isScalar(e: Expr): boolean {
  return e.kind !== "list" && e.kind !== "object" && e.kind !== "heredoc";
}

function heredocMarker(lines: string[]): string {
  let marker = "EOT";
  for (let i = 2; lines.some((l) => l.trim() === marker); i++) marker = `EOT${i}`;
  return marker;
}

/** Returns the lines of an expression. The first line follows `name = `; the others carry their own indent. */
function printExpr(e: Expr, depth: number): string[] {
  switch (e.kind) {
    case "string":
      return [quote(e.value)];
    case "number":
      return [String(e.value)];
    case "bool":
      return [String(e.value)];
    case "null":
      return ["null"];
    case "ref":
      return [e.path];
    case "heredoc": {
      const lines = e.value.slice(0, -1).split("\n");
      const marker = heredocMarker(lines);
      return [
        `<<-${marker}`,
        ...lines.map((l) => (l === "" ? "" : `${pad(depth + 1)}${escapeTemplate(l)}`)),
        `${pad(depth)}${marker}`,
      ];
    }
    case "list": {
      if (e.items.length === 0) return ["[]"];
      if (e.items.every(isScalar)) {
        return [`[${e.items.map((i) => printExpr(i, depth)[0]).join(", ")}]`];
      }
      const out = ["["];
      for (const item of e.items) {
        const [first, ...rest] = printExpr(item, depth + 1);
        out.push(`${pad(depth + 1)}${first}`, ...rest);
        out[out.length - 1] += ",";
      }
      out.push(`${pad(depth)}]`);
      return out;
    }
    case "object":
      if (e.body.length === 0) return ["{}"];
      return ["{", ...printBody(e.body, depth + 1), `${pad(depth)}}`];
  }
}

function objectKey(name: string): string {
  return IDENTIFIER.test(name) ? name : quote(name);
}

/**
 * Prints a body in the layout of `terraform fmt`: the `=` signs of consecutive one-line attributes
 * align. A multi-line value, a block, a comment, or a blank line ends the group. A heredoc stays in the
 * group: `terraform fmt` skips its content lines.
 */
function printBody(items: BodyItem[], depth: number): string[] {
  const out: string[] = [];
  let group: { line: number; name: string; value: string }[] = [];
  const flush = () => {
    const width = Math.max(...group.map((g) => g.name.length));
    for (const g of group) out[g.line] = `${pad(depth)}${g.name.padEnd(width)} = ${g.value}`;
    group = [];
  };

  items.forEach((item, i) => {
    const prev = items[i - 1];
    const separate =
      prev !== undefined &&
      item.kind !== "blank" &&
      (prev.kind === "block" || (item.kind === "block" && prev.kind === "attribute"));
    if (separate) {
      flush();
      out.push("");
    }
    switch (item.kind) {
      case "blank":
        flush();
        out.push("");
        break;
      case "comment":
        flush();
        for (const line of item.text.split("\n")) out.push(`${pad(depth)}# ${line}`.trimEnd());
        break;
      case "block": {
        flush();
        const labels = item.labels.map((l) => ` "${escape(l)}"`).join("");
        out.push(`${pad(depth)}${item.type}${labels} {`, ...printBody(item.body, depth + 1));
        out.push(`${pad(depth)}}`);
        break;
      }
      case "attribute": {
        const name = objectKey(item.name);
        const [first = "", ...rest] = printExpr(item.value, depth);
        if (rest.length === 0 || item.value.kind === "heredoc") {
          group.push({ line: out.length, name, value: first });
          out.push("", ...rest);
        } else {
          flush();
          out.push(`${pad(depth)}${name} = ${first}`, ...rest);
        }
        break;
      }
    }
  });
  if (group.length > 0) flush();
  return out;
}

export function print(items: BodyItem[]): string {
  return `${printBody(items, 0).join("\n")}\n`;
}
