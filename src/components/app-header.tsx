import { ArrowUpRight, Keyboard, Monitor, Moon, Sun } from "lucide-react";
import { memo, type ReactNode } from "react";

import { useTheme } from "@/components/theme-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PROVIDER_VERSIONS, type ProviderVersion } from "@/lib/provider-versions";

const THEMES = [
  { value: "light", label: "Light theme", icon: Sun },
  { value: "system", label: "System theme", icon: Monitor },
  { value: "dark", label: "Dark theme", icon: Moon },
] as const;

const LINKS = [
  { href: "https://github.com/vanillauys/terraform-provider-dokploy", label: "GitHub" },
  { href: "https://registry.terraform.io/providers/vanillauys/dokploy/latest", label: "Registry" },
];

/** The light, system, and dark theme buttons. Press D to switch between light and dark. */
export const ThemeToggle = memo(function ThemeToggle({ touch = false }: { touch?: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <ToggleGroup
      aria-label="Theme"
      data-testid="theme-toggle"
      variant="segmented"
      size={touch ? "touch" : "sm"}
      spacing={0}
      value={[theme]}
      onValueChange={(next) => {
        const picked = THEMES.find((t) => t.value === next[0]);
        if (picked) setTheme(picked.value);
      }}
    >
      {THEMES.map(({ value, label, icon: Icon }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          aria-label={label}
          title={label}
          data-testid={`theme-${value}`}
        >
          <Icon aria-hidden="true" />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
});

export const ShortcutsButton = memo(function ShortcutsButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      shape="pill"
      aria-label="Keyboard shortcuts"
      aria-keyshortcuts="?"
      title="Keyboard shortcuts (?)"
      onClick={onClick}
      data-testid="shortcuts-open"
    >
      <Keyboard aria-hidden="true" />
    </Button>
  );
});

/** The slim top bar: the name, the provider version, and the links. */
export const AppHeader = memo(function AppHeader({
  version,
  onVersionChange,
  children,
}: {
  version: ProviderVersion;
  onVersionChange: (version: ProviderVersion) => void;
  /** More controls at the end of the bar, for example the theme on a small screen. */
  children?: ReactNode;
}) {
  return (
    <header className="border-b bg-background/85 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 motion-preset-focus items-center justify-center rounded-lg bg-primary font-heading text-base font-bold text-primary-foreground font-expanded motion-duration-700"
          >
            Tf
          </span>
          <div className="flex min-w-0 flex-col">
            <h1 className="font-heading text-lg leading-tight font-bold tracking-tight font-expanded">
              Dokploy Starter
            </h1>
            <p className="truncate text-xs text-muted-foreground">
              Build a Dokploy server. Get the Terraform files.
            </p>
          </div>
        </div>
        <nav
          aria-label="Settings and links"
          className="flex flex-wrap items-center gap-1 max-sm:w-full max-sm:justify-between sm:gap-2"
        >
          <div className="flex items-center gap-2">
            <label htmlFor="provider-version" className="text-xs text-muted-foreground">
              Provider
            </label>
            <Select
              items={PROVIDER_VERSIONS.map((v) => ({ value: v, label: `v${v}` }))}
              value={version}
              onValueChange={(next) => {
                const picked = PROVIDER_VERSIONS.find((v) => v === next);
                if (picked) onVersionChange(picked);
              }}
            >
              <SelectTrigger id="provider-version" data-testid="provider-version" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDER_VERSIONS.map((v) => (
                  <SelectItem key={v} value={v}>
                    v{v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {link.label}
              <ArrowUpRight aria-hidden="true" data-icon="inline-end" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ))}
          {children}
        </nav>
      </div>
    </header>
  );
});
