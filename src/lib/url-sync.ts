import { z } from "zod";

/** The config of the page and its link to the `c` search value. */
export interface UrlSyncState<T> {
  config: T;
  /** The config that the URL holds. When it is not `config`, a URL write is due. */
  synced: T;
  /** The last `c` value that the page saw. */
  seen: string;
  /** The values that the page wrote and the router did not give back yet. */
  pending: string[];
}

/** The first state. `due` is an edit that the last page did not write to the URL. */
export function initialUrlSync<T>(
  value: string,
  decode: (value: string) => T,
  due?: string,
): UrlSyncState<T> {
  const synced = decode(value);
  const config = due === undefined ? synced : decode(due);
  return { config, synced, seen: value, pending: [] };
}

/**
 * Gives the state after the URL value changed. A value that the page wrote changes nothing. A
 * value from outside (back, forward, a pasted link) replaces the config and cancels a due write.
 */
export function followUrl<T>(
  state: UrlSyncState<T>,
  value: string,
  decode: (value: string) => T,
): UrlSyncState<T> {
  if (value === state.seen) return state;
  const index = state.pending.indexOf(value);
  if (index !== -1) return { ...state, seen: value, pending: state.pending.slice(index + 1) };
  const config = decode(value);
  return { config, synced: config, seen: value, pending: [] };
}

/** Gives the state after the page wrote `value` for `config` to the URL. */
export function wroteUrl<T>(state: UrlSyncState<T>, config: T, value: string): UrlSyncState<T> {
  return { ...state, synced: config, pending: [...state.pending, value] };
}

/**
 * A reload reads the URL before the page can write a due edit. The page keeps the edit in session
 * storage for the next load of the same URL.
 */
const DUE_KEY = "dokploy-starter:due-edit";
const DueEdit = z.object({ href: z.string(), value: z.string() });

/** Keeps a due `c` value for the next load of `href`. */
export function saveDueEdit(href: string, value: string): void {
  sessionStorage.setItem(DUE_KEY, JSON.stringify({ href, value }));
}

/** Gives the due `c` value of the last page when this page has the same URL. */
export function readDueEdit(href: string): string | undefined {
  const raw = sessionStorage.getItem(DUE_KEY);
  if (raw === null) return undefined;
  try {
    const due = DueEdit.parse(JSON.parse(raw));
    return due.href === href ? due.value : undefined;
  } catch {
    return undefined;
  }
}

export function clearDueEdit(): void {
  sessionStorage.removeItem(DUE_KEY);
}
