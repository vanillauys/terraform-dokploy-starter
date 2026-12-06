import type { Config } from "@/lib/config";

import { type AttrValue, type Attributes, DANGLING_INDEX, type RefTarget } from "./model";

/** A change to one list of the config. The references to the items of the list follow it. */
export type ListOp =
  | { kind: "add" }
  | { kind: "remove"; index: number }
  | { kind: "move"; from: number; to: number }
  /** The copy goes to `index + 1`. */
  | { kind: "duplicate"; index: number };

/** The preset lists that a reference names by position. */
export type IndexedKind = "application" | "compose" | "database" | "notification";

/** Returns the new position of an item after a list change, or `DANGLING_INDEX` when it is gone. */
export function newIndex(index: number, op: ListOp): number {
  if (index === DANGLING_INDEX) return index;
  switch (op.kind) {
    case "add":
      return index;
    case "remove":
      if (index === op.index) return DANGLING_INDEX;
      return index > op.index ? index - 1 : index;
    case "duplicate":
      return index > op.index ? index + 1 : index;
    case "move": {
      if (index === op.from) return op.to;
      if (op.from < op.to && index > op.from && index <= op.to) return index - 1;
      if (op.from > op.to && index >= op.to && index < op.from) return index + 1;
      return index;
    }
  }
}

type MapTarget = (target: RefTarget) => RefTarget;

/** Changes the targets of the references in a value. An unchanged value keeps its identity. */
function mapValue(value: AttrValue, fn: MapTarget): AttrValue {
  switch (value.kind) {
    case "ref": {
      const target = fn(value.target);
      return target === value.target ? value : { ...value, target };
    }
    case "list": {
      const items = mapArray(value.items, (item) => mapValue(item, fn));
      return items === value.items ? value : { ...value, items };
    }
    case "map": {
      const entries = mapArray(value.entries, (e) => {
        const v = mapValue(e.value, fn);
        return v === e.value ? e : { ...e, value: v };
      });
      return entries === value.entries ? value : { ...value, entries };
    }
    case "object": {
      const attributes = mapAttributes(value.attributes, fn);
      return attributes === value.attributes ? value : { ...value, attributes };
    }
    case "objects": {
      const items = mapArray(value.items, (item) => mapAttributes(item, fn));
      return items === value.items ? value : { ...value, items };
    }
    default:
      return value;
  }
}

function mapArray<T>(list: T[], fn: (item: T) => T): T[] {
  let changed = false;
  const out = list.map((item) => {
    const next = fn(item);
    if (next !== item) changed = true;
    return next;
  });
  return changed ? out : list;
}

export function mapAttributes(attributes: Attributes, fn: MapTarget): Attributes {
  let changed = false;
  const out: Attributes = {};
  for (const [name, v] of Object.entries(attributes)) {
    const next = mapValue(v, fn);
    if (next !== v) changed = true;
    out[name] = next;
  }
  return changed ? out : attributes;
}

function mapExtra(extra: Attributes | undefined, fn: MapTarget): Attributes | undefined {
  return extra === undefined ? undefined : mapAttributes(extra, fn);
}

/** Like `{ ...item, extra }`, but keeps the item when the extra attributes did not change. */
function withExtra<T extends { extra?: Attributes | undefined }>(item: T, fn: MapTarget): T {
  const extra = mapExtra(item.extra, fn);
  return extra === item.extra ? item : { ...item, extra };
}

function withDomain<
  T extends { extra?: Attributes | undefined; domain: { extra?: Attributes | undefined } | null },
>(item: T, fn: MapTarget): T {
  const next = withExtra(item, fn);
  if (item.domain === null) return next;
  const domain = withExtra(item.domain, fn);
  return domain === item.domain ? next : { ...next, domain };
}

/**
 * Changes the target of each reference of a config: in the extra resources and in the extra
 * attributes of each preset object. The parts that do not change keep their identity.
 */
export function mapConfigRefs(config: Config, fn: MapTarget): Config {
  const resources = mapArray(config.resources, (r) => {
    const attributes = mapAttributes(r.attributes, fn);
    return attributes === r.attributes ? r : { ...r, attributes };
  });
  const projectExtra = mapExtra(config.project.extra, fn);
  const devExtra = mapExtra(config.project.devExtra, fn);
  const project =
    projectExtra === config.project.extra && devExtra === config.project.devExtra
      ? config.project
      : { ...config.project, extra: projectExtra, devExtra };
  const destinationExtra = mapExtra(config.backups.destinationExtra, fn);
  const backupExtra = mapExtra(config.backups.backupExtra, fn);
  const backups =
    destinationExtra === config.backups.destinationExtra &&
    backupExtra === config.backups.backupExtra
      ? config.backups
      : { ...config.backups, destinationExtra, backupExtra };
  const applications = mapArray(config.applications, (a) => withDomain(a, fn));
  const composes = mapArray(config.composes, (c) => withDomain(c, fn));
  const databases = mapArray(config.databases, (d) => withExtra(d, fn));
  const notifications = mapArray(config.notifications, (n) => withExtra(n, fn));
  if (
    resources === config.resources &&
    project === config.project &&
    backups === config.backups &&
    applications === config.applications &&
    composes === config.composes &&
    databases === config.databases &&
    notifications === config.notifications
  ) {
    return config;
  }
  return {
    ...config,
    resources,
    project,
    backups,
    applications,
    composes,
    databases,
    notifications,
  };
}

/**
 * Rewrites the references to the items of one preset list after a change to that list. A
 * reference to a removed item becomes dangling (`DANGLING_INDEX`), so the UI reports it.
 */
export function reindexPreset(config: Config, kind: IndexedKind, op: ListOp): Config {
  if (op.kind === "add") return config;
  return mapConfigRefs(config, (target) => {
    if (target.kind !== kind) return target;
    const index = newIndex(target.index, op);
    return index === target.index ? target : { ...target, index };
  });
}

/** The keys of the extra resources that a reference of the config names. */
export function referencedKeys(config: Config): Set<string> {
  const out = new Set<string>();
  mapConfigRefs(config, (target) => {
    if (target.kind === "resource") out.add(target.key);
    return target;
  });
  return out;
}
