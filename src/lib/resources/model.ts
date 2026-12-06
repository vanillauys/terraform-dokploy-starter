import { z } from "zod";

/** The deepest nesting of values in one attribute. The deepest attribute of the provider needs 5. */
export const MAX_DEPTH = 6;
export const MAX_RESOURCES = 100;
export const MAX_ATTRIBUTES = 100;
export const MAX_ITEMS = 100;
export const MAX_STRING = 20000;

/** An attribute name of the provider schema. It starts with a letter, so `__proto__` cannot pass. */
export const ATTRIBUTE_NAME = /^[a-z][a-z0-9_]{0,63}$/;
/** The stable key of an extra resource. References use it, so it does not change when the list order changes. */
export const RESOURCE_KEY = /^[a-z][a-z0-9_-]{0,31}$/;
/** A resource type or a data source type of the provider. */
export const RESOURCE_TYPE = /^dokploy_[a-z0-9_]{1,60}$/;
/** A Terraform traversal with a declared root: `var.x`, `data.type.name.attr`, or `type.name.attr`. */
export const EXPRESSION =
  /^(var\.[a-z_][a-z0-9_]*|data\.dokploy_[a-z0-9_]+\.[a-z_][a-z0-9_-]*\.[a-z_][a-z0-9_]*|dokploy_[a-z0-9_]+\.[a-z_][a-z0-9_-]*\.[a-z_][a-z0-9_]*)(\.[a-z_][a-z0-9_]*|\[\d{1,4}\])*$/;

const NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,62}$/;
const ONE_LINE = /^[^\r\n]*$/;

const index = z.number().int().min(0).max(99);

/**
 * The index of a reference whose preset target the user removed. No preset list holds 100 items, so
 * the reference stays dangling, and the generator reports it, until the user picks a new target.
 */
export const DANGLING_INDEX = 99;

export const RefTarget = z.discriminatedUnion("kind", [
  /** An extra resource or data source of the config, by its key. */
  z.object({ kind: z.literal("resource"), key: z.string().regex(RESOURCE_KEY) }),
  z.object({ kind: z.literal("project") }),
  z.object({ kind: z.literal("environment"), environment: z.enum(["production", "dev"]) }),
  z.object({ kind: z.literal("application"), index }),
  z.object({ kind: z.literal("compose"), index }),
  z.object({ kind: z.literal("database"), index }),
  z.object({ kind: z.literal("destination") }),
  z.object({ kind: z.literal("notification"), index }),
  z.object({ kind: z.literal("github") }),
  z.object({ kind: z.literal("gitlab") }),
]);
export type RefTarget = z.infer<typeof RefTarget>;
/** A preset object that a reference can point to. An index counts in the matching list of the config. */
export type PresetTarget = Exclude<RefTarget, { kind: "resource" }>;
export type PresetTargetKind = PresetTarget["kind"];

/** A text that names one target, for example `application:0` or `resource:r3`. */
export function refTargetKey(target: RefTarget): string {
  switch (target.kind) {
    case "resource":
      return `resource:${target.key}`;
    case "environment":
      return `environment:${target.environment}`;
    case "application":
    case "compose":
    case "database":
    case "notification":
      return `${target.kind}:${target.index}`;
    default:
      return target.kind;
  }
}

export type MapEntry = { key: string; value: AttrValue };

// The value types are recursive. z.infer cannot infer a recursive union, so the type comes first.
export type AttrValue =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "bool"; value: boolean }
  /** A list or a set of values. */
  | { kind: "list"; items: AttrValue[] }
  /** A map. The entries keep their order. */
  | { kind: "map"; entries: MapEntry[] }
  /** A single nested object. */
  | { kind: "object"; attributes: Attributes }
  /** A list or a set of nested objects. */
  | { kind: "objects"; items: Attributes[] }
  /** An attribute of another block. The generator writes the traversal, for example `dokploy_project.main.id`. */
  | { kind: "ref"; target: RefTarget; attribute: string }
  /** A value from a generated sensitive variable. The config and the share link never hold the secret. */
  | { kind: "secret" }
  /** A value from a generated input variable. */
  | { kind: "variable"; description?: string | undefined; example?: string | undefined }
  /** A traversal that must point to a declared variable or block, for example `var.dokploy_endpoint`. */
  | { kind: "expr"; value: string };

export type Attributes = { [name: string]: AttrValue };

const text = z.string().max(MAX_STRING);

export const AttrValue: z.ZodType<AttrValue> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("string"), value: text }),
    z.object({ kind: z.literal("number"), value: z.number().finite() }),
    z.object({ kind: z.literal("bool"), value: z.boolean() }),
    z.object({ kind: z.literal("list"), items: z.array(AttrValue).max(MAX_ITEMS) }),
    z.object({
      kind: z.literal("map"),
      entries: z
        .array(z.object({ key: z.string().min(1).max(255).regex(ONE_LINE), value: AttrValue }))
        .max(MAX_ITEMS),
    }),
    z.object({ kind: z.literal("object"), attributes: AttributeRecord }),
    z.object({ kind: z.literal("objects"), items: z.array(AttributeRecord).max(MAX_ITEMS) }),
    z.object({
      kind: z.literal("ref"),
      target: RefTarget,
      attribute: z.string().regex(ATTRIBUTE_NAME),
    }),
    z.object({ kind: z.literal("secret") }),
    z.object({
      kind: z.literal("variable"),
      description: z.string().max(255).regex(ONE_LINE).optional(),
      example: z.string().max(1000).regex(ONE_LINE).optional(),
    }),
    z.object({ kind: z.literal("expr"), value: z.string().max(255).regex(EXPRESSION) }),
  ]),
);

const AttributeRecord: z.ZodType<Attributes> = z.lazy(() =>
  z
    .record(z.string().regex(ATTRIBUTE_NAME), AttrValue)
    .refine((r) => Object.keys(r).length <= MAX_ATTRIBUTES),
);

/** The nesting depth of a value: 1 for a literal, one more for each list, map, or object. */
export function depth(value: AttrValue): number {
  switch (value.kind) {
    case "list":
      return 1 + Math.max(0, ...value.items.map(depth));
    case "map":
      return 1 + Math.max(0, ...value.entries.map((e) => depth(e.value)));
    case "object":
      return 1 + Math.max(0, ...Object.values(value.attributes).map(depth));
    case "objects":
      return 1 + Math.max(0, ...value.items.flatMap((item) => Object.values(item).map(depth)));
    default:
      return 1;
  }
}

/**
 * The attributes of one block. A damaged or too deep entry falls out, and the other entries stay.
 * A value that is not an object gives an empty record.
 */
export const AttributeMap = z.unknown().transform((input): Attributes => {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return {};
  const out: Attributes = {};
  let count = 0;
  for (const [name, raw] of Object.entries(input)) {
    if (count >= MAX_ATTRIBUTES || !ATTRIBUTE_NAME.test(name)) continue;
    const parsed = AttrValue.safeParse(raw);
    if (!parsed.success || depth(parsed.data) > MAX_DEPTH) continue;
    out[name] = parsed.data;
    count++;
  }
  return out;
});

/** More attributes for a block that a preset object writes. Absent means none. */
export const ExtraAttributes = AttributeMap.optional();

export const ResourceMode = z.enum(["resource", "data"]);
export type ResourceMode = z.infer<typeof ResourceMode>;

export const ExtraResource = z.object({
  /** The stable key. References to this resource use it. */
  key: z.string().regex(RESOURCE_KEY),
  /** A resource type, or a data source type when `mode` is `data`. */
  type: z.string().regex(RESOURCE_TYPE),
  /** Absent means `resource`. */
  mode: ResourceMode.optional(),
  /** The source of the Terraform label. The generator makes it a unique identifier. */
  name: z.string().trim().regex(NAME),
  attributes: AttributeMap,
});
export type ExtraResource = z.infer<typeof ExtraResource>;

/** The extra resources of a config. A damaged item or a second item with the same key falls out. */
export const ExtraResources = z
  .unknown()
  .transform((input): ExtraResource[] => {
    if (!Array.isArray(input)) return [];
    const out: ExtraResource[] = [];
    const keys = new Set<string>();
    for (const raw of input) {
      if (out.length >= MAX_RESOURCES) break;
      const parsed = ExtraResource.safeParse(raw);
      if (!parsed.success || keys.has(parsed.data.key)) continue;
      keys.add(parsed.data.key);
      out.push(parsed.data);
    }
    return out;
  })
  .default([]);

/**
 * Returns a key that no resource of the list has, for example `r3`. `taken` holds more keys to skip,
 * for example the keys that a dangling reference still names.
 */
export function newResourceKey(
  resources: readonly { key: string }[],
  taken: Iterable<string> = [],
): string {
  const used = new Set([...resources.map((r) => r.key), ...taken]);
  let n = resources.length + 1;
  while (used.has(`r${n}`)) n++;
  return `r${n}`;
}

/** Short constructors for values. */
export const value = {
  string: (v: string): AttrValue => ({ kind: "string", value: v }),
  number: (v: number): AttrValue => ({ kind: "number", value: v }),
  bool: (v: boolean): AttrValue => ({ kind: "bool", value: v }),
  list: (...items: AttrValue[]): AttrValue => ({ kind: "list", items }),
  strings: (...items: string[]): AttrValue => ({
    kind: "list",
    items: items.map((v) => ({ kind: "string", value: v })),
  }),
  map: (entries: Record<string, string | AttrValue>): AttrValue => ({
    kind: "map",
    entries: Object.entries(entries).map(([key, v]) => ({
      key,
      value: typeof v === "string" ? { kind: "string", value: v } : v,
    })),
  }),
  object: (attributes: Attributes): AttrValue => ({ kind: "object", attributes }),
  objects: (...items: Attributes[]): AttrValue => ({ kind: "objects", items }),
  ref: (target: RefTarget, attribute = "id"): AttrValue => ({ kind: "ref", target, attribute }),
  resource: (key: string, attribute = "id"): AttrValue => ({
    kind: "ref",
    target: { kind: "resource", key },
    attribute,
  }),
  secret: (): AttrValue => ({ kind: "secret" }),
  variable: (description?: string, example?: string): AttrValue => ({
    kind: "variable",
    ...(description === undefined ? {} : { description }),
    ...(example === undefined ? {} : { example }),
  }),
  expr: (v: string): AttrValue => ({ kind: "expr", value: v }),
};
