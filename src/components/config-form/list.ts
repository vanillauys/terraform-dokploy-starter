import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { useAnnounce } from "@/hooks/use-announcer";
import type { Config } from "@/lib/config";

import { focusLater, type ItemActions, MAX_ITEMS, move } from "./form-section";

export type Update = (change: (config: Config) => Config) => void;

function uniqueName<T>(items: readonly T[], nameOf: (item: T) => string, base: string): string {
  const names = new Set(items.map(nameOf));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

/**
 * The add, move, duplicate, and remove actions of one list, with focus moves and announcements.
 * `actions` keeps its identity, so that an item that did not change does not render again.
 */
export function useListActions<T>(options: {
  items: readonly T[];
  set: (items: T[]) => void;
  prefix: string;
  kind: string;
  nameOf: (item: T) => string;
  rename: (item: T, name: string) => T;
  addButtonId: string;
}) {
  const { items, set, prefix, kind, nameOf, rename } = options;
  const announce = useAnnounce();
  const [added, setAdded] = useState<number | undefined>(undefined);
  const full = items.length >= MAX_ITEMS;
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });

  const add = (item: T) => {
    if (full) return;
    const named = rename(item, uniqueName(items, nameOf, nameOf(item)));
    set([...items, named]);
    setAdded(items.length);
    announce(`Added ${kind} ${nameOf(named)}. It has ${items.length + 1} of ${MAX_ITEMS} places.`);
    focusLater(`${prefix}-${items.length}-name`);
  };

  const actions = useMemo<ItemActions>(
    () => ({
      onMove: (index, to) => {
        const o = latest.current;
        o.set(move(o.items, index, to));
        const item = o.items[index];
        if (item !== undefined)
          announce(`Moved ${o.kind} ${o.nameOf(item)} to position ${to + 1} of ${o.items.length}.`);
        const edge = to === 0 || to === o.items.length - 1;
        focusLater(`${o.prefix}-${to}-${edge ? "toggle" : to < index ? "move-up" : "move-down"}`);
      },
      onDuplicate: (index) => {
        const o = latest.current;
        const item = o.items[index];
        if (item === undefined || o.items.length >= MAX_ITEMS) return;
        const copy = o.rename(item, uniqueName(o.items, o.nameOf, `${o.nameOf(item)}-copy`));
        o.set([...o.items.slice(0, index + 1), copy, ...o.items.slice(index + 1)]);
        setAdded(index + 1);
        announce(`Duplicated ${o.kind} ${o.nameOf(item)} as ${o.nameOf(copy)}.`);
        focusLater(`${o.prefix}-${index + 1}-toggle`);
      },
      onRemove: (index) => {
        const o = latest.current;
        const item = o.items[index];
        o.set(o.items.filter((_, i) => i !== index));
        if (item !== undefined) announce(`Removed ${o.kind} ${o.nameOf(item)}.`);
        const next = Math.min(index, o.items.length - 2);
        focusLater(next >= 0 ? `${o.prefix}-${next}-toggle` : o.addButtonId);
      },
    }),
    [announce],
  );

  return { add, actions, added, full };
}
