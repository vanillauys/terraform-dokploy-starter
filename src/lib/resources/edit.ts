import type { AttrValue, Attributes } from "./model";

const isIndex = (segment: string) => /^\d+$/.test(segment);

/**
 * Reads the value at a path. A name descends into a nested object, and a number descends into one
 * item of a list of nested objects, for example `["ports", "0", "target_port"]`.
 */
export function getAt(attributes: Attributes, path: readonly string[]): AttrValue | undefined {
  const [head, next, ...rest] = path;
  if (head === undefined) return undefined;
  const value = attributes[head];
  if (next === undefined || value === undefined) return value;
  if (isIndex(next)) {
    if (value.kind !== "objects") return undefined;
    const item = value.items[Number(next)];
    return item === undefined ? undefined : getAt(item, rest);
  }
  return value.kind === "object" ? getAt(value.attributes, [next, ...rest]) : undefined;
}

/**
 * Returns a copy of the attributes with the value at a path set. `undefined` removes the
 * attribute, so that an unset value is not written. A missing parent object starts empty.
 */
export function setAt(
  attributes: Attributes,
  path: readonly string[],
  value: AttrValue | undefined,
): Attributes {
  const [head, next, ...rest] = path;
  if (head === undefined) return attributes;
  if (next === undefined) {
    if (value === undefined) {
      if (!(head in attributes)) return attributes;
      return Object.fromEntries(Object.entries(attributes).filter(([name]) => name !== head));
    }
    return { ...attributes, [head]: value };
  }
  const current = attributes[head];
  if (isIndex(next)) {
    const items = current?.kind === "objects" ? current.items : [];
    const i = Number(next);
    const item = setAt(items[i] ?? {}, rest, value);
    const copy = [...items];
    copy[i] = item;
    return { ...attributes, [head]: { kind: "objects", items: copy } };
  }
  const inner = current?.kind === "object" ? current.attributes : {};
  return {
    ...attributes,
    [head]: { kind: "object", attributes: setAt(inner, [next, ...rest], value) },
  };
}
