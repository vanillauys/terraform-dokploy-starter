import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

import type { ProviderVersion } from "@/lib/provider-versions";
import { type Attribute, loadProviderSchema, NestedType, type ProviderSchema } from "@/lib/schema";

type State =
  | { status: "loading" }
  | { status: "ready"; schema: ProviderSchema }
  | { status: "error"; retry: () => void };

const LOADING: State = { status: "loading" };
const SchemaContext = createContext<State>(LOADING);

const cache = new Map<ProviderVersion, Promise<ProviderSchema>>();

function load(version: ProviderVersion): Promise<ProviderSchema> {
  let promise = cache.get(version);
  if (!promise) {
    promise = loadProviderSchema(version);
    promise.catch(() => cache.delete(version));
    cache.set(version, promise);
  }
  return promise;
}

/** Loads the provider schema of a version. The same promise serves each caller. */
export function loadSchema(version: ProviderVersion): Promise<ProviderSchema> {
  return load(version);
}

export type SchemaState = State;

/** Loads the provider schema of a version: for the field help and for the extra resources. */
export function useSchemaLoader(version: ProviderVersion): State {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; state: State } | undefined>(undefined);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const key = `${version}#${attempt}`;

  useEffect(() => {
    let live = true;
    load(version).then(
      (schema) => live && setResult({ key, state: { status: "ready", schema } }),
      () => live && setResult({ key, state: { status: "error", retry } }),
    );
    return () => {
      live = false;
    };
  }, [key, version, retry]);

  return result?.key === key ? result.state : LOADING;
}

/** Gives the schema state of `useSchemaLoader` to the fields below. */
export function ProviderSchemaProvider({ state, children }: { state: State; children: ReactNode }) {
  return <SchemaContext.Provider value={state}>{children}</SchemaContext.Provider>;
}

export function useProviderSchema(): State {
  return useContext(SchemaContext);
}

/** A resource type and an attribute path, for example `["dokploy_application", "github.owner"]`. */
export type AttributeRef = readonly [resource: string, path: string];

function find(
  attributes: Record<string, Attribute> | undefined,
  path: string[],
): Attribute | undefined {
  const [head, ...rest] = path;
  if (head === undefined) return undefined;
  const attribute = attributes?.[head];
  if (rest.length === 0) return attribute;
  const nested = NestedType.safeParse(attribute?.nested_type);
  return find(nested.success ? nested.data.attributes : undefined, rest);
}

/** Returns the provider description of an attribute: a string when known, null when the schema has none, undefined while it loads. */
export function useAttributeHelp(ref: AttributeRef | undefined): string | null | undefined {
  const state = useProviderSchema();
  if (ref === undefined) return null;
  if (state.status === "loading") return undefined;
  if (state.status === "error") return null;
  const [resource, path] = ref;
  const block = resource.startsWith("data.")
    ? state.schema.data_source_schemas[resource.slice("data.".length)]?.block
    : state.schema.resource_schemas[resource]?.block;
  return find(block?.attributes, path.split("."))?.description ?? null;
}
