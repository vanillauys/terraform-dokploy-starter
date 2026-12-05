import { useState } from "react";

import { useAnnounce } from "@/hooks/use-announcer";
import type { Config } from "@/lib/config";

import { focusLater, type ItemActions, MAX_ITEMS, move } from "./form-section";

export type Update = (change: (config: Config) => Config) => void;

/** The add, move, duplicate, and remove actions of one list, with focus moves and announcements. */
export function useListActions<T>({
  items,
  set,
  prefix,
  kind,
  nameOf,
  rename,
  addButtonId,
}: {
  items: readonly T[];
  set: (items: T[]) => void;
  prefix: string;
  kind: string;
  nameOf: (item: T) => string;
  rename: (item: T, name: string) => T;
  addButtonId: string;
}) {
  const announce = useAnnounce();
  const [added, setAdded] = useState<number | undefined>(undefined);
  const full = items.length >= MAX_ITEMS;

  const uniqueName = (base: string) => {
    const names = new Set(items.map(nameOf));
    if (!names.has(base)) return base;
    let i = 2;
    while (names.has(`${base}-${i}`)) i++;
    return `${base}-${i}`;
  };

  const add = (item: T) => {
    if (full) return;
    const named = rename(item, uniqueName(nameOf(item)));
    set([...items, named]);
    setAdded(items.length);
    announce(`Added ${kind} ${nameOf(named)}. It has ${items.length + 1} of ${MAX_ITEMS} places.`);
    focusLater(`${prefix}-${items.length}-name`);
  };

  const actions = (index: number): ItemActions => ({
    onMove: (to) => {
      set(move(items, index, to));
      const item = items[index];
      if (item !== undefined)
        announce(`Moved ${kind} ${nameOf(item)} to position ${to + 1} of ${items.length}.`);
      const edge = to === 0 || to === items.length - 1;
      focusLater(`${prefix}-${to}-${edge ? "toggle" : to < index ? "move-up" : "move-down"}`);
    },
    onDuplicate: () => {
      const item = items[index];
      if (item === undefined || full) return;
      const copy = rename(item, uniqueName(`${nameOf(item)}-copy`));
      set([...items.slice(0, index + 1), copy, ...items.slice(index + 1)]);
      setAdded(index + 1);
      announce(`Duplicated ${kind} ${nameOf(item)} as ${nameOf(copy)}.`);
      focusLater(`${prefix}-${index + 1}-toggle`);
    },
    onRemove: () => {
      const item = items[index];
      set(items.filter((_, i) => i !== index));
      if (item !== undefined) announce(`Removed ${kind} ${nameOf(item)}.`);
      const next = Math.min(index, items.length - 2);
      focusLater(next >= 0 ? `${prefix}-${next}-toggle` : addButtonId);
    },
  });

  return { add, actions, added, full };
}
