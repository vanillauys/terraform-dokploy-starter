import { memo } from "react";

import type { Config } from "@/lib/config";

/** Links to the form sections, with the count of each block (chunking, goal gradient). */
export const SectionNav = memo(function SectionNav({ config }: { config: Config }) {
  const backups = config.backups.enabled;
  const items = [
    { id: "project", label: "Project", count: undefined },
    { id: "applications", label: "Apps", count: config.applications.length },
    { id: "composes", label: "Compose", count: config.composes.length },
    { id: "databases", label: "Databases", count: config.databases.length },
    { id: "backups", label: "Backups", count: backups ? "on" : "off" },
    { id: "notifications", label: "Alerts", count: config.notifications.length },
  ];
  return (
    <nav aria-label="Form sections" className="-mx-1 scrollbar-none min-w-0 flex-1 overflow-x-auto">
      <ul className="flex items-center gap-1">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#section-${item.id}`}
              data-testid={`nav-${item.id}`}
              className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {item.label}
              {item.count !== undefined && (
                <span className="rounded-sm bg-muted px-1 font-mono text-xs text-foreground tabular-nums">
                  {item.count}
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
});
