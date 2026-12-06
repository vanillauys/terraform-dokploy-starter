import { ArrowDown, ArrowUp, ChevronDown, CopyPlus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";

import { ElementTile, type TileKind } from "@/components/element-tile";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The most items of one kind. It matches the limit in the config schema. */
export const MAX_ITEMS = 20;

export function FormSection({
  id,
  index,
  title,
  summary,
  actions,
  children,
}: {
  id: string;
  index: number;
  title: string;
  summary: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={`section-${id}`}
      aria-labelledby={`section-${id}-title`}
      data-testid={`section-${id}`}
      className="flex scroll-mt-28 flex-col gap-4"
    >
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b pb-3">
        <div className="flex items-baseline gap-3">
          <span aria-hidden="true" className="font-mono text-xs text-muted-foreground tabular-nums">
            {String(index).padStart(2, "0")}
          </span>
          <div className="flex flex-col gap-0.5">
            <h2
              id={`section-${id}-title`}
              className="font-heading text-lg font-semibold tracking-tight font-semi-expanded"
            >
              {title}
            </h2>
            <p className="text-sm text-muted-foreground">{summary}</p>
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

/** An empty list that says what the block does and how to add one. */
export function EmptyState({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed bg-card/60 p-5">
      <p className="max-w-prose text-sm text-muted-foreground">{children}</p>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

/** The actions of the items of one list. Each one takes the position of the item. */
export interface ItemActions {
  onMove: (index: number, to: number) => void;
  onDuplicate: (index: number) => void;
  onRemove: (index: number) => void;
}

/** One list item: a header that opens the details, and the item actions. */
export function ItemCard({
  id,
  tile,
  icon,
  status,
  title,
  meta,
  kind,
  index,
  count,
  canDuplicate,
  defaultOpen,
  actions,
  children,
}: {
  id: string;
  tile?: TileKind;
  /** A mark that replaces the element tile, for example the icon of a resource type. */
  icon?: ReactNode;
  /** A mark after the title, for example the problem count. */
  status?: ReactNode;
  title: string;
  meta: ReactNode;
  kind: string;
  index: number;
  count: number;
  canDuplicate: boolean;
  defaultOpen: boolean;
  actions: ItemActions;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // The fields mount on the first open and stay, so that a closed item costs little to render.
  const [visited, setVisited] = useState(defaultOpen);
  return (
    <li
      data-testid={id}
      className="motion-preset-slide-up-sm rounded-lg border bg-card shadow-xs motion-duration-300"
    >
      <div className="flex items-center gap-2 p-2 pl-3">
        <button
          type="button"
          id={`${id}-toggle`}
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={() => {
            setOpen(!open);
            setVisited(true);
          }}
          className="group/toggle flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {icon ?? (tile && <ElementTile kind={tile} />)}
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <span className="sr-only">{`${title}, ${kind}`}</span>
              <span aria-hidden="true" className="truncate">
                {title}
              </span>
              {status}
            </span>
            <span className="truncate text-xs text-muted-foreground">{meta}</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </button>
        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Move ${kind} ${title} up`}
            disabled={index === 0}
            onClick={() => actions.onMove(index, index - 1)}
            data-testid={`${id}-move-up`}
          >
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Move ${kind} ${title} down`}
            disabled={index === count - 1}
            onClick={() => actions.onMove(index, index + 1)}
            data-testid={`${id}-move-down`}
          >
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Duplicate ${kind} ${title}`}
            disabled={!canDuplicate}
            onClick={() => actions.onDuplicate(index)}
            data-testid={`${id}-duplicate`}
          >
            <CopyPlus aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${kind} ${title}`}
            onClick={() => actions.onRemove(index)}
            data-testid={`${id}-remove`}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>
      <fieldset
        id={`${id}-body`}
        aria-labelledby={`${id}-toggle`}
        hidden={!open}
        className="motion-preset-fade border-t px-4 pt-4 pb-5 motion-duration-200"
      >
        {visited && <div className="grid gap-4 sm:grid-cols-2">{children}</div>}
      </fieldset>
    </li>
  );
}

/** Returns a copy of a list with one item moved. */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  const [item] = out.splice(from, 1);
  if (item !== undefined) out.splice(to, 0, item);
  return out;
}

/** Gives "a" or "an" before a name, for example "an Email notification". */
export function withArticle(name: string): string {
  return /^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`;
}

/** Moves the focus to an element after React renders it. */
export function focusLater(id: string): void {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}
