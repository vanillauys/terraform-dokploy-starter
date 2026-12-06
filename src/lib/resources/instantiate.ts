import type { Config } from "@/lib/config";

import { PRESET_TARGET_TYPES } from "./describe";
import { DATA_SOURCE_EXAMPLES, RESOURCE_EXAMPLES } from "./fixtures";
import {
  type AttrValue,
  type Attributes,
  type ExtraResource,
  newResourceKey,
  type PresetTarget,
  type RefTarget,
  type ResourceMode,
} from "./model";
import { referencedKeys } from "./reindex";

/** The type of each example key, with `data.` for a data source, for example `registry` to `dokploy_registry`. */
const EXAMPLE_TYPES = new Map(
  [...DATA_SOURCE_EXAMPLES, ...RESOURCE_EXAMPLES].map((r) => [
    r.key,
    r.mode === "data" ? `data.${r.type}` : r.type,
  ]),
);

const qualified = (r: ExtraResource) => (r.mode === "data" ? `data.${r.type}` : r.type);

const usesSource = (config: Config, type: "github" | "gitlab") =>
  [...config.applications, ...config.composes].some((s) => s.source.type === type);

/** True when the config holds the preset block that a target names. */
export function presetExists(config: Config, target: PresetTarget): boolean {
  switch (target.kind) {
    case "project":
      return true;
    case "environment":
      return target.environment === "production" || config.project.dev;
    case "application":
      return target.index < config.applications.length;
    case "compose":
      return target.index < config.composes.length;
    case "database":
      return target.index < config.databases.length;
    case "notification":
      return target.index < config.notifications.length;
    case "destination":
      return config.backups.enabled;
    case "github":
      return usesSource(config, "github");
    case "gitlab":
      return usesSource(config, "gitlab");
  }
}

const FIXED_PRESETS: readonly PresetTarget[] = [
  { kind: "project" },
  { kind: "environment", environment: "production" },
  { kind: "destination" },
  { kind: "github" },
  { kind: "gitlab" },
  { kind: "application", index: 0 },
  { kind: "compose", index: 0 },
];

/** A preset block of the config with the given type, for example the first postgres database. */
function presetOfType(config: Config, type: string): PresetTarget | undefined {
  const found = FIXED_PRESETS.find(
    (t) => PRESET_TARGET_TYPES[t.kind].includes(type) && presetExists(config, t),
  );
  if (found !== undefined) return found;
  const database = config.databases.findIndex((d) => `dokploy_${d.engine}` === type);
  if (database !== -1) return { kind: "database", index: database };
  const notification = config.notifications.findIndex(
    (n) => `dokploy_${n.type}_notification` === type,
  );
  if (notification !== -1) return { kind: "notification", index: notification };
  return undefined;
}

/** An extra resource of the config with one of the types. */
function resourceOfType(config: Config, types: readonly string[]): RefTarget | undefined {
  const found = config.resources.find((r) => types.includes(qualified(r)));
  return found === undefined ? undefined : { kind: "resource", key: found.key };
}

/**
 * Points a reference of an example to a block of the config that fits: the same target when it
 * exists, else a block of the same type. Undefined when the config has no block that fits.
 */
function adapt(config: Config, target: RefTarget): RefTarget | undefined {
  if (target.kind === "resource") {
    const type = EXAMPLE_TYPES.get(target.key);
    if (type === undefined) return undefined;
    return resourceOfType(config, [type]) ?? presetOfType(config, type);
  }
  if (presetExists(config, target)) return target;
  return resourceOfType(config, PRESET_TARGET_TYPES[target.kind]);
}

function adaptValue(config: Config, value: AttrValue): AttrValue | undefined {
  switch (value.kind) {
    case "ref": {
      const target = adapt(config, value.target);
      return target === undefined ? undefined : { ...value, target };
    }
    case "list":
      return { ...value, items: value.items.flatMap((i) => adaptValue(config, i) ?? []) };
    case "map":
      return {
        ...value,
        entries: value.entries.flatMap((e) => {
          const v = adaptValue(config, e.value);
          return v === undefined ? [] : [{ ...e, value: v }];
        }),
      };
    case "object":
      return { ...value, attributes: adaptAttributes(config, value.attributes) };
    case "objects":
      return { ...value, items: value.items.map((item) => adaptAttributes(config, item)) };
    default:
      return value;
  }
}

function adaptAttributes(config: Config, attributes: Attributes): Attributes {
  const out: Attributes = {};
  for (const [name, v] of Object.entries(attributes)) {
    const next = adaptValue(config, v);
    if (next !== undefined) out[name] = next;
  }
  return out;
}

/** Returns the example of a type, or undefined when the type has none. */
export function exampleOf(type: string, mode: ResourceMode): ExtraResource | undefined {
  const list = mode === "data" ? DATA_SOURCE_EXAMPLES : RESOURCE_EXAMPLES;
  return list.find((r) => r.type === type);
}

/**
 * Makes a new extra resource for a config. From the example, each reference points to a block of
 * the config that fits, and a reference without such a block falls out. The key is new, also among
 * the keys that dangling references still name, so that no old reference attaches to it.
 */
export function newResource(
  config: Config,
  type: string,
  mode: ResourceMode,
  fromExample: boolean,
): ExtraResource {
  const example = fromExample ? exampleOf(type, mode) : undefined;
  return {
    key: newResourceKey(config.resources, referencedKeys(config)),
    type,
    ...(mode === "data" ? { mode } : {}),
    name: example?.name ?? type.replace(/^dokploy_/, ""),
    attributes: example === undefined ? {} : adaptAttributes(config, example.attributes),
  };
}
