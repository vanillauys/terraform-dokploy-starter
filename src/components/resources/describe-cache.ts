import {
  type DescribeOptions,
  describeResource,
  type ResourceDescription,
} from "@/lib/resources/describe";
import type { ResourceMode } from "@/lib/resources/model";
import type { ProviderSchema } from "@/lib/schema";

const cache = new WeakMap<ProviderSchema, Map<string, ResourceDescription | undefined>>();

/** `describeResource` with a cache for each schema, type, mode, and preset kind. */
export function describeCached(
  schema: ProviderSchema,
  type: string,
  mode: ResourceMode,
  preset?: DescribeOptions["preset"],
): ResourceDescription | undefined {
  let byKey = cache.get(schema);
  if (byKey === undefined) {
    byKey = new Map();
    cache.set(schema, byKey);
  }
  const key = `${mode}:${type}:${preset ?? ""}`;
  if (!byKey.has(key)) {
    byKey.set(key, describeResource(schema, type, mode, preset === undefined ? {} : { preset }));
  }
  return byKey.get(key);
}
