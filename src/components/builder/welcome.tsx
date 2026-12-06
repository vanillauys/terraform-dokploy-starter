import { LayoutTemplate, Plus } from "lucide-react";
import { memo } from "react";

import { ElementTile } from "@/components/element-tile";
import { Button } from "@/components/ui/button";
import { DOMAIN, type DomainId } from "@/lib/domains";

const NEXT: DomainId[] = ["services", "databases", "notifications", "resources"];

/** The first state of a config with only a project: it invites the next part or a preset. */
export const Welcome = memo(function Welcome({
  onAdd,
  onPresets,
}: {
  onAdd: (id: DomainId) => void;
  onPresets: () => void;
}) {
  return (
    <section
      aria-labelledby="welcome-title"
      data-testid="welcome"
      className="mb-8 flex motion-preset-slide-up-sm flex-col gap-4 rounded-xl border border-dashed border-ring/60 bg-accent/40 p-5 motion-duration-500"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="welcome-title"
          className="font-heading text-lg font-semibold tracking-tight font-semi-expanded"
        >
          Your build has a project. Add the next part.
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Each part adds its blocks to the Terraform files. Or start from a preset.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {NEXT.map((id) => (
          <Button
            key={id}
            variant="outline"
            size="lg"
            onClick={() => onAdd(id)}
            data-testid={`welcome-${id}`}
          >
            <ElementTile kind={DOMAIN[id].tile} size="sm" />
            <Plus aria-hidden="true" className="-mr-0.5" />
            {DOMAIN[id].label}
          </Button>
        ))}
        <Button variant="secondary" size="lg" onClick={onPresets} data-testid="welcome-presets">
          <LayoutTemplate aria-hidden="true" data-icon="inline-start" />
          Start from a preset
        </Button>
      </div>
    </section>
  );
});
