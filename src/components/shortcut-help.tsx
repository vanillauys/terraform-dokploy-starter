import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import type { Shortcut } from "@/hooks/use-shortcuts";

export function ShortcutHelp({
  open,
  onOpenChange,
  shortcuts,
  extra,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shortcuts: Shortcut[];
  extra: { keys: string[]; label: string }[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="shortcut-help">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            The shortcuts do not work while the focus is in a field.
          </DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col divide-y">
          {helpRows(shortcuts, extra).map((s) => (
            <div key={s.label} className="flex items-center justify-between gap-4 py-2">
              <dt className="text-sm">{s.label}</dt>
              <dd className="flex shrink-0 gap-1">
                {s.keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

/** Groups the shortcut list for the help dialog. */
export function helpRows(shortcuts: Shortcut[], extra: { keys: string[]; label: string }[]) {
  const rows = new Map<string, string[]>();
  for (const s of shortcuts) rows.set(s.label, [...(rows.get(s.label) ?? []), s.key]);
  const shortened = [...rows].map(([label, keys]) => ({
    label,
    keys: keys.length > 3 ? [keys[0] ?? "", "to", keys.at(-1) ?? ""] : keys,
  }));
  return [...shortened, ...extra];
}
