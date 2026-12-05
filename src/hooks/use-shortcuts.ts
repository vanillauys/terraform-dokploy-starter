import { useEffect, useEffectEvent } from "react";

export interface Shortcut {
  /** The value of `KeyboardEvent.key`, for example `c`, `?` or `]`. */
  key: string;
  /** The text in the shortcut help, for example "Copy the current file". */
  label: string;
  run: () => void;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return (
    target.closest("input, textarea, select, [contenteditable='true'], [role='listbox']") !== null
  );
}

/** Runs single-key shortcuts. They do not fire while the user types in a field or a dialog is open. */
export function useShortcuts(shortcuts: Shortcut[]): void {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const shortcut = shortcuts.find((s) => s.key === event.key);
    if (!shortcut) return;
    event.preventDefault();
    shortcut.run();
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (document.querySelector("[role='dialog'][data-open], [role='alertdialog'][data-open]"))
        return;
      onKey(event);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
