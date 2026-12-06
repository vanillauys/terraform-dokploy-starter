import { ChevronDown, Plus } from "lucide-react";
import { memo, type ReactNode } from "react";

import { ElementTile, type TileKind } from "@/components/element-tile";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Application, Compose } from "@/lib/config";

import { ApplicationList, NEW_APPS, useApplications } from "./applications-section";
import { ComposeList, NEW_COMPOSES, useComposes } from "./compose-section";
import { FormSection, MAX_ITEMS } from "./form-section";
import type { Update } from "./list";

const APP_TILES: Record<Application["source"]["type"], TileKind> = {
  github: "github",
  gitlab: "gitlab",
  docker: "docker",
};
const COMPOSE_TILES: Record<Compose["source"]["type"], TileKind> = {
  raw: "compose",
  github: "github",
  gitlab: "gitlab",
};

/** One group of the Services panel, with its heading and count. */
function Group({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section
      id={`section-${id}`}
      aria-labelledby={`section-${id}-title`}
      data-testid={`section-${id}`}
      className="flex flex-col gap-3"
    >
      <h3
        id={`section-${id}-title`}
        className="flex items-baseline gap-2 text-sm font-medium text-muted-foreground"
      >
        {title}
        <span className="font-mono text-xs tabular-nums">
          {count}/{MAX_ITEMS}
        </span>
      </h3>
      {children}
    </section>
  );
}

/** A choice in the empty state: a kind of service and its sources. */
function Choice({
  tile,
  title,
  text,
  children,
}: {
  tile: TileKind;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-dashed bg-card/60 p-4">
      <div className="flex items-center gap-3">
        <ElementTile kind={tile} />
        <h3 className="font-medium">{title}</h3>
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">{text}</p>
      <div className="mt-auto flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** The applications and the compose services: the containers that the project runs. */
export const ServicesSection = memo(function ServicesSection({
  applications,
  composes,
  devExists,
  update,
}: {
  applications: Application[];
  composes: Compose[];
  devExists: boolean;
  update: Update;
}) {
  const apps = useApplications(
    applications,
    update,
    composes.length > 0 ? "services-add" : "applications-add-github",
  );
  const stacks = useComposes(
    composes,
    update,
    applications.length > 0 ? "services-add" : "composes-add-raw",
  );
  const empty = applications.length === 0 && composes.length === 0;

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button id="services-add" variant="outline" size="sm" data-testid="services-add" />}
      >
        <Plus aria-hidden="true" data-icon="inline-start" />
        Add a service
        <ChevronDown aria-hidden="true" data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Application</DropdownMenuLabel>
          {NEW_APPS.map((n) => (
            <DropdownMenuItem
              key={n.type}
              disabled={apps.list.full}
              onClick={() => apps.add(n.type)}
              aria-label={`Application ${n.label.toLowerCase()}`}
              data-testid={`services-add-application-${n.type}`}
            >
              <ElementTile kind={APP_TILES[n.type]} size="sm" />
              {n.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Compose service</DropdownMenuLabel>
          {NEW_COMPOSES.map((n) => (
            <DropdownMenuItem
              key={n.type}
              disabled={stacks.list.full}
              onClick={() => stacks.add(n.type)}
              aria-label={`Compose service ${n.label.toLowerCase()}`}
              data-testid={`services-add-compose-${n.type}`}
            >
              <ElementTile kind={COMPOSE_TILES[n.type]} size="sm" />
              {n.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <FormSection
      id="services"
      index={2}
      title="Services"
      summary={
        empty
          ? "The containers that the project runs: applications and compose stacks."
          : `${applications.length} ${applications.length === 1 ? "application" : "applications"} and ${composes.length} compose ${composes.length === 1 ? "service" : "services"}. Each one can have a domain.`
      }
      actions={empty ? undefined : menu}
    >
      {empty ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Choice
            tile="docker"
            title="Application"
            text="One service. Dokploy builds it from a GitHub or GitLab repository, or pulls a Docker image. Give it a domain and Traefik serves it over HTTPS."
          >
            {NEW_APPS.map((n) => (
              <Button
                key={n.type}
                id={`applications-add-${n.type}`}
                variant="outline"
                size="sm"
                onClick={() => apps.add(n.type)}
                data-testid={`applications-add-${n.type}`}
              >
                <ElementTile kind={APP_TILES[n.type]} size="sm" />
                {n.label}
              </Button>
            ))}
          </Choice>
          <Choice
            tile="compose"
            title="Compose service"
            text="A full docker-compose stack. Paste the file here, or point to a file in a GitHub or GitLab repository."
          >
            {NEW_COMPOSES.map((n) => (
              <Button
                key={n.type}
                id={`composes-add-${n.type}`}
                variant="outline"
                size="sm"
                onClick={() => stacks.add(n.type)}
                data-testid={`composes-add-${n.type}`}
              >
                <ElementTile kind={COMPOSE_TILES[n.type]} size="sm" />
                {n.label}
              </Button>
            ))}
          </Choice>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {applications.length > 0 && (
            <Group id="applications" title="Applications" count={applications.length}>
              <ApplicationList
                items={applications}
                devExists={devExists}
                added={apps.list.added}
                full={apps.list.full}
                actions={apps.list.actions}
                onChange={apps.setItem}
              />
            </Group>
          )}
          {composes.length > 0 && (
            <Group id="composes" title="Compose services" count={composes.length}>
              <ComposeList
                items={composes}
                devExists={devExists}
                added={stacks.list.added}
                full={stacks.list.full}
                actions={stacks.list.actions}
                onChange={stacks.setItem}
              />
            </Group>
          )}
        </div>
      )}
    </FormSection>
  );
});
