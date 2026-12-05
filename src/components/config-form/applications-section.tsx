import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Application,
  type BuildType,
  type Config,
  Domain,
  DockerSource,
  GitHubSource,
  GitLabSource,
} from "@/lib/config";

import { ChoiceField, SelectField, TextField } from "./fields";
import { EmptyState, FormSection, ItemCard, MAX_ITEMS } from "./form-section";
import { type Update, useListActions } from "./list";
import { FORMAT } from "./messages";
import {
  DomainFields,
  EnvironmentField,
  EnvVarsField,
  GIT_DEFAULTS,
  GitFields,
  toLabel,
} from "./shared-fields";

const NAME = Application.shape.name.unwrap().unwrap();
const IMAGE = DockerSource.shape.image.unwrap().unwrap();

type Source = Application["source"];

const BUILD_TYPES: { value: BuildType; label: string }[] = [
  { value: "nixpacks", label: "Nixpacks" },
  { value: "dockerfile", label: "Dockerfile" },
  { value: "railpack", label: "Railpack" },
  { value: "heroku_buildpacks", label: "Heroku buildpacks" },
  { value: "paketo_buildpacks", label: "Paketo buildpacks" },
  { value: "static", label: "Static" },
];

function withSourceType(prev: Source, type: Source["type"]): Source {
  const git =
    prev.type === "docker"
      ? GIT_DEFAULTS
      : { owner: prev.owner, repository: prev.repository, branch: prev.branch };
  if (type === "github") return GitHubSource.parse({ type, ...git });
  if (type === "gitlab") return GitLabSource.parse({ type, ...git });
  return DockerSource.parse({ type });
}

function describe(source: Source): string {
  if (source.type === "docker") return source.image;
  return `${source.owner}/${source.repository} @ ${source.branch}`;
}

const NEW_APPS: { type: Source["type"]; label: string }[] = [
  { type: "github", label: "From GitHub" },
  { type: "gitlab", label: "From GitLab" },
  { type: "docker", label: "From a Docker image" },
];

export function ApplicationsSection({ config, update }: { config: Config; update: Update }) {
  const items = config.applications;
  const set = (applications: Application[]) => update((c) => ({ ...c, applications }));
  const list = useListActions({
    items,
    set,
    prefix: "applications",
    kind: "application",
    nameOf: (a) => a.name,
    rename: (a, name) => ({ ...a, name }),
    addButtonId: "applications-add-github",
  });
  const setItem = (i: number, app: Application) =>
    set(items.map((old, j) => (j === i ? app : old)));
  const add = (type: Source["type"]) => {
    const base = Application.parse({});
    list.add({
      ...base,
      name: type === "docker" ? "app" : "web",
      source: withSourceType(base.source, type),
    });
  };
  const addButtons = NEW_APPS.map((n) => (
    <Button
      key={n.type}
      id={`applications-add-${n.type}`}
      variant="outline"
      size="sm"
      disabled={list.full}
      onClick={() => add(n.type)}
      data-testid={`applications-add-${n.type}`}
    >
      <Plus aria-hidden="true" data-icon="inline-start" />
      {n.label}
    </Button>
  ));

  return (
    <FormSection
      id="applications"
      index={2}
      title="Applications"
      summary={
        items.length === 0
          ? "One service each, built from Git or pulled as an image."
          : `${items.length} of ${MAX_ITEMS}. Each one can have a domain.`
      }
      actions={items.length > 0 ? addButtons : undefined}
    >
      {items.length === 0 ? (
        <EmptyState actions={addButtons}>
          An application runs one service. Dokploy builds it from a GitHub or GitLab repository, or
          pulls a Docker image. Give it a domain and Traefik serves it over HTTPS.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Applications">
          {items.map((app, i) => {
            const id = `applications-${i}`;
            const source = app.source;
            return (
              <ItemCard
                // oxlint-disable-next-line react/no-array-index-key -- The items have no id. The position is the identity.
                key={i}
                id={id}
                tile={source.type}
                title={app.name}
                meta={`${app.environment} · ${describe(source)}${app.domain ? ` · ${app.domain.host}` : ""}`}
                kind="application"
                index={i}
                count={items.length}
                canDuplicate={!list.full}
                defaultOpen={i === list.added || items.length === 1}
                actions={list.actions(i)}
              >
                <TextField
                  id={`${id}-name`}
                  label="Name"
                  value={app.name}
                  onChange={(name) => setItem(i, { ...app, name })}
                  schema={NAME}
                  format={FORMAT.name}
                  help={["dokploy_application", "name"]}
                />
                <EnvironmentField
                  id={`${id}-environment`}
                  value={app.environment}
                  devExists={config.project.dev}
                  onChange={(environment) => setItem(i, { ...app, environment })}
                  resource="dokploy_application"
                />
                <div className="sm:col-span-2">
                  <ChoiceField
                    id={`${id}-source`}
                    label="Source"
                    value={source.type}
                    onChange={(type) =>
                      setItem(i, { ...app, source: withSourceType(source, type) })
                    }
                    options={[
                      { value: "github", label: "GitHub", tile: "github" },
                      { value: "gitlab", label: "GitLab", tile: "gitlab" },
                      { value: "docker", label: "Docker image", tile: "docker" },
                    ]}
                  />
                </div>
                {source.type === "docker" ? (
                  <div className="sm:col-span-2">
                    <TextField
                      id={`${id}-image`}
                      label="Image"
                      value={source.image}
                      onChange={(image) => setItem(i, { ...app, source: { ...source, image } })}
                      schema={IMAGE}
                      format={FORMAT.image}
                      help={["dokploy_application", "docker.image"]}
                    />
                  </div>
                ) : (
                  <>
                    <GitFields
                      id={id}
                      source={source}
                      resource="dokploy_application"
                      onChange={(next) => setItem(i, { ...app, source: next })}
                    />
                    <SelectField
                      id={`${id}-build-type`}
                      label="Build type"
                      value={app.buildType}
                      options={BUILD_TYPES}
                      onChange={(buildType) => setItem(i, { ...app, buildType })}
                      help={["dokploy_application", "build.type"]}
                    />
                  </>
                )}
                <DomainFields
                  id={id}
                  domain={app.domain}
                  fallback={Domain.parse({ host: `${toLabel(app.name)}.example.com` })}
                  onChange={(domain) => setItem(i, { ...app, domain })}
                />
                <EnvVarsField
                  id={id}
                  vars={app.env}
                  onChange={(env) => setItem(i, { ...app, env })}
                />
              </ItemCard>
            );
          })}
        </ul>
      )}
    </FormSection>
  );
}
