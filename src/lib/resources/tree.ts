import { type Attribute, type CtyType, NestedType, type ProviderSchema } from "@/lib/schema";

import type { ResourceMode } from "./model";

/** An attribute of the provider schema with typed nesting. `Attribute` cannot infer its recursive part. */
export interface SchemaAttribute {
  type: CtyType | undefined;
  nested: SchemaNested | undefined;
  description: string;
  required: boolean;
  optional: boolean;
  computed: boolean;
  sensitive: boolean;
  writeOnly: boolean;
  deprecated: boolean;
}

export interface SchemaNested {
  mode: "single" | "list" | "set" | "map";
  attributes: SchemaAttributes;
  minItems: number | undefined;
  maxItems: number | undefined;
}

export type SchemaAttributes = Record<string, SchemaAttribute>;

function convert(attributes: Record<string, Attribute> | undefined): SchemaAttributes {
  const out: SchemaAttributes = {};
  for (const [name, a] of Object.entries(attributes ?? {})) {
    const nested = a.nested_type === undefined ? undefined : NestedType.safeParse(a.nested_type);
    out[name] = {
      type: a.type,
      nested:
        nested?.success === true
          ? {
              mode: nested.data.nesting_mode,
              attributes: convert(nested.data.attributes),
              minItems: nested.data.min_items,
              maxItems: nested.data.max_items,
            }
          : undefined,
      description: a.description ?? "",
      required: a.required ?? false,
      optional: a.optional ?? false,
      computed: a.computed ?? false,
      sensitive: a.sensitive ?? false,
      writeOnly: a.write_only ?? false,
      deprecated: a.deprecated ?? false,
    };
  }
  return out;
}

const cache = new WeakMap<ProviderSchema, Map<string, SchemaAttributes>>();

/** Returns the attributes of a resource type or a data source type, or undefined for an unknown type. */
export function schemaAttributes(
  schema: ProviderSchema,
  type: string,
  mode: ResourceMode,
): SchemaAttributes | undefined {
  const record = mode === "data" ? schema.data_source_schemas : schema.resource_schemas;
  const block = record[type]?.block;
  if (block === undefined) return undefined;
  let byType = cache.get(schema);
  if (byType === undefined) {
    byType = new Map();
    cache.set(schema, byType);
  }
  const key = `${mode}:${type}`;
  let attributes = byType.get(key);
  if (attributes === undefined) {
    attributes = convert(block.attributes);
    byType.set(key, attributes);
  }
  return attributes;
}
