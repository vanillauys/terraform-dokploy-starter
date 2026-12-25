import { CornerDownLeft, Search } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CATEGORIES, resourceTypes, type ResourceTypeInfo } from "@/lib/resources/describe";
import { exampleOf } from "@/lib/resources/instantiate";
import type { ResourceMode } from "@/lib/resources/model";
import type { ProviderSchema } from "@/lib/schema";
import { cn } from "@/lib/utils";

import { ResourceIcon } from "./resource-icon";

const cache = new WeakMap<ProviderSchema, Record<ResourceMode, ResourceTypeInfo[]>>();

function typesOf(schema: ProviderSchema): Record<ResourceMode, ResourceTypeInfo[]> {
  let found = cache.get(schema);
  if (found === undefined) {
    found = { resource: resourceTypes(schema, "resource"), data: resourceTypes(schema, "data") };
    cache.set(schema, found);
  }
  return found;
}

function includesAll(text: string, words: string[]): boolean {
  const lower = text.toLowerCase();
  return words.every((w) => lower.includes(w));
}

const matches = (info: ResourceTypeInfo, words: string[]) =>
  includesAll(`${info.title} ${info.type} ${info.category} ${info.summary}`, words);

const matchesName = (info: ResourceTypeInfo, words: string[]) =>
  includesAll(`${info.title} ${info.type}`, words);

export const optionId = (info: ResourceTypeInfo) =>
  `picker-${info.mode === "data" ? "data-" : ""}${info.type.replace(/^dokploy_/, "")}`;

/**
 * The resource picker: a command palette over each resource type (or data source type) of the
 * provider. Type to filter, move with the arrow keys, and press Enter to add. The input follows the
 * combobox pattern; the list follows the listbox pattern with one group for each category.
 */
export function ResourcePicker({
  open,
  onOpenChange,
  schema,
  onPick,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schema: ProviderSchema;
  onPick: (type: string, mode: ResourceMode, fromExample: boolean) => void;
  finalFocus: () => HTMLElement | true;
}) {
  const [mode, setMode] = useState<ResourceMode>("resource");
  const [query, setQuery] = useState("");
  /** Null until the user moves the selection. Then the first type whose name matches is selected. */
  const [active, setActive] = useState<number | null>(null);
  const [fromExample, setFromExample] = useState(true);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    // Each open starts with an empty filter, at the top of the list.
    if (open) {
      setQuery("");
      setActive(null);
    }
  }
  const listId = useId();
  const all = typesOf(schema);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all[mode].filter((info) => matches(info, words));
  const best = Math.max(
    0,
    shown.findIndex((info) => matchesName(info, words)),
  );
  const index = Math.min(active ?? best, shown.length - 1);
  const current = shown[index];
  const groups = CATEGORIES.map((category) => ({
    category,
    items: shown.filter((i) => i.category === category),
  })).filter((g) => g.items.length > 0);
  const example = current === undefined ? undefined : exampleOf(current.type, current.mode);

  useEffect(() => {
    if (current === undefined) return;
    document.getElementById(optionId(current))?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const pick = (info: ResourceTypeInfo | undefined, invert: boolean) => {
    if (info === undefined) return;
    onPick(info.type, info.mode, invert ? !fromExample : fromExample);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key];
    if (step !== undefined && shown.length > 0) {
      e.preventDefault();
      const next =
        Math.abs(step) === 1 ? (index + step + shown.length) % shown.length : index + step;
      setActive(Math.max(0, Math.min(shown.length - 1, next)));
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(current, e.shiftKey);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="resource-picker" finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>Add a resource</DialogTitle>
          <DialogDescription>
            Any {mode === "data" ? "data source" : "resource"} of the provider. The example is a
            working start that you can change.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
            />
            <Input
              id="resource-picker-input"
              data-testid="resource-picker-input"
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The input is the combobox of the listbox below (WAI-ARIA combobox pattern).
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={current === undefined ? undefined : optionId(current)}
              aria-label={`Filter the ${shown.length} ${mode === "data" ? "data sources" : "resource types"}`}
              placeholder="Search: port, mount, cron"
              autoComplete="off"
              spellCheck={false}
              value={query}
              variant="command"
              onChange={(e) => {
                setQuery(e.currentTarget.value);
                setActive(null);
              }}
              onKeyDown={onKeyDown}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <ToggleGroup
              variant="segmented"
              spacing={0}
              value={[mode]}
              aria-label="Kind of block"
              data-testid="resource-picker-mode"
              onValueChange={(next) => {
                const picked = next[0];
                if (picked === "resource" || picked === "data") {
                  setMode(picked);
                  setActive(null);
                }
              }}
            >
              <ToggleGroupItem value="resource" data-testid="resource-picker-mode-resource">
                Resources
                <span className="font-mono text-xs tabular-nums">{all.resource.length}</span>
              </ToggleGroupItem>
              <ToggleGroupItem value="data" data-testid="resource-picker-mode-data">
                Data sources
                <span className="font-mono text-xs tabular-nums">{all.data.length}</span>
              </ToggleGroupItem>
            </ToggleGroup>
            <label
              htmlFor="resource-picker-example"
              className="flex min-h-11 items-center gap-2 text-sm sm:min-h-0"
            >
              <Switch
                id="resource-picker-example"
                checked={fromExample}
                onCheckedChange={setFromExample}
                data-testid="resource-picker-example"
              />
              Start from the example
            </label>
          </div>
        </div>
        <div className="grid min-h-0 gap-4 sm:grid-cols-5">
          <div
            id={listId}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A native select cannot show an icon, a summary, and groups in each option.
            role="listbox"
            aria-label={mode === "data" ? "Data sources" : "Resource types"}
            data-testid="resource-picker-list"
            className="-mx-1 h-80 overflow-y-auto overscroll-contain px-1 sm:col-span-3 sm:h-96"
          >
            {groups.length === 0 && (
              <output className="block px-2 py-6 text-center text-sm text-muted-foreground">
                No type matches “{query}”.
              </output>
            )}
            {groups.map((g) => {
              const headingId = `${listId}-${g.category.replaceAll(" ", "-")}`;
              return (
                <div
                  key={g.category}
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A listbox groups its options with role group.
                  role="group"
                  aria-labelledby={headingId}
                  className="pb-2"
                >
                  <div
                    id={headingId}
                    role="presentation"
                    className="sticky top-0 z-10 bg-popover px-2 pt-1 pb-1.5 font-mono text-xs tracking-wide text-muted-foreground uppercase"
                  >
                    {g.category}
                  </div>
                  {g.items.map((info) => {
                    const selected = info === current;
                    return (
                      // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- The combobox input keeps the focus and handles the keys (aria-activedescendant).
                      <div
                        key={info.type}
                        id={optionId(info)}
                        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A native option cannot hold this content.
                        role="option"
                        aria-selected={selected}
                        data-testid={optionId(info)}
                        onMouseMove={() => {
                          if (!selected) setActive(shown.indexOf(info));
                        }}
                        onClick={() => pick(info, false)}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5",
                          selected && "bg-accent text-accent-foreground",
                        )}
                      >
                        <ResourceIcon type={info.type} category={info.category} size="md" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex min-w-0 items-baseline gap-2">
                            <span className="truncate text-sm font-medium">{info.title}</span>
                            <code className="hidden truncate text-xs text-muted-foreground sm:inline">
                              {info.type}
                            </code>
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {info.summary}
                          </span>
                        </span>
                        {selected && (
                          <CornerDownLeft
                            aria-hidden="true"
                            className="hidden size-4 shrink-0 text-muted-foreground sm:block"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          {current !== undefined && (
            <aside
              aria-label="The selected type"
              className="hidden flex-col gap-3 rounded-xl border bg-card p-4 sm:col-span-2 sm:flex"
              data-testid="resource-picker-detail"
            >
              <div className="flex items-center gap-3">
                <ResourceIcon type={current.type} category={current.category} size="lg" />
                <div className="flex min-w-0 flex-col">
                  <p className="font-heading font-semibold font-semi-expanded">{current.title}</p>
                  <code className="truncate text-xs text-muted-foreground">
                    {current.mode === "data" ? `data.${current.type}` : current.type}
                  </code>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">{current.summary}</p>
              {example !== undefined && (
                <div className="flex flex-col gap-1.5">
                  <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
                    The example sets
                  </p>
                  <ul className="flex flex-wrap gap-1">
                    {Object.keys(example.attributes).map((name) => (
                      <li
                        key={name}
                        className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-xs"
                      >
                        {name}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="mt-auto flex flex-col gap-2">
                <Button
                  onClick={() => pick(current, !fromExample)}
                  data-testid="resource-picker-add"
                >
                  {example === undefined ? "Add it" : "Add with the example"}
                  <Kbd aria-hidden="true">{fromExample ? "↵" : "⇧↵"}</Kbd>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => pick(current, fromExample)}
                  data-testid="resource-picker-empty"
                >
                  Start empty
                  <Kbd aria-hidden="true">{fromExample ? "⇧↵" : "↵"}</Kbd>
                </Button>
              </div>
            </aside>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
