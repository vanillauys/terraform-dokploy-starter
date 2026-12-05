import { z } from "zod";

import type { ProviderVersion } from "@/lib/provider-versions";

export const PROVIDER_ADDRESS = "registry.terraform.io/vanillauys/dokploy";

// The encoding of a cty JSON type is a recursive union of strings and tuples. z.infer cannot infer it.
export type CtyType =
  | "string"
  | "number"
  | "bool"
  | "dynamic"
  | ["list" | "set" | "map", CtyType]
  | ["tuple", CtyType[]]
  | ["object", Record<string, CtyType>]
  | ["object", Record<string, CtyType>, string[]];

export const CtyType: z.ZodType<CtyType> = z.lazy(() =>
  z.union([
    z.enum(["string", "number", "bool", "dynamic"]),
    z.tuple([z.enum(["list", "set", "map"]), CtyType]),
    z.tuple([z.literal("tuple"), z.array(CtyType)]),
    z.tuple([z.literal("object"), z.record(z.string(), CtyType)]),
    z.tuple([z.literal("object"), z.record(z.string(), CtyType), z.array(z.string())]),
  ]),
);

const DescriptionKind = z.enum(["plain", "markdown"]);

export const Attribute = z
  .object({
    type: CtyType.optional(),
    get nested_type() {
      return NestedType.optional();
    },
    description: z.string().optional(),
    description_kind: DescriptionKind.optional(),
    required: z.boolean().optional(),
    optional: z.boolean().optional(),
    computed: z.boolean().optional(),
    sensitive: z.boolean().optional(),
    write_only: z.boolean().optional(),
    deprecated: z.boolean().optional(),
  })
  .refine((a) => (a.type === undefined) !== (a.nested_type === undefined), {
    message: "An attribute must have exactly one of type and nested_type",
  });
export type Attribute = z.infer<typeof Attribute>;

export const NestedType = z.object({
  nesting_mode: z.enum(["single", "list", "set", "map"]),
  get attributes() {
    return z.record(z.string(), Attribute).optional();
  },
  min_items: z.number().int().optional(),
  max_items: z.number().int().optional(),
});
export type NestedType = z.infer<typeof NestedType>;

export const Block = z.object({
  attributes: z.record(z.string(), Attribute).optional(),
  get block_types() {
    return z.record(z.string(), BlockType).optional();
  },
  description: z.string().optional(),
  description_kind: DescriptionKind.optional(),
  deprecated: z.boolean().optional(),
});
export type Block = z.infer<typeof Block>;

export const BlockType = z.object({
  nesting_mode: z.enum(["single", "group", "list", "set", "map"]),
  get block() {
    return Block;
  },
  min_items: z.number().int().optional(),
  max_items: z.number().int().optional(),
});
export type BlockType = z.infer<typeof BlockType>;

export const Schema = z.object({
  version: z.number().int(),
  block: Block,
});
export type Schema = z.infer<typeof Schema>;

export const ProviderSchema = z.object({
  provider: Schema,
  resource_schemas: z.record(z.string(), Schema),
  data_source_schemas: z.record(z.string(), Schema),
});
export type ProviderSchema = z.infer<typeof ProviderSchema>;

export const SchemaFile = z.object({
  format_version: z.string(),
  provider_schemas: z.object({ [PROVIDER_ADDRESS]: ProviderSchema }),
});
export type SchemaFile = z.infer<typeof SchemaFile>;

export async function loadProviderSchema(version: ProviderVersion): Promise<ProviderSchema> {
  const res = await fetch(`/schemas/schema-v${version}.json`);
  return SchemaFile.parse(await res.json()).provider_schemas[PROVIDER_ADDRESS];
}
