import { memo, useCallback } from "react";

import {
  Application,
  type BuildType,
  Domain,
  DockerSource,
  GitHubSource,
  GitLabSource,
} from "@/lib/config";
import { type ListOp, reindexPreset } from "@/lib/resources/reindex";

import { ExtraSettings } from "./extra-settings";
import { ChoiceField, SelectField, TextField } from "./fields";
import { ItemCard, type ItemActions } from "./form-section";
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

export const NEW_APPS: { type: Source["type"]; label: string }[] = [
  { type: "github", label: "From GitHub" },
  { type: "gitlab", label: "From GitLab" },
  { type: "docker", label: "From a Docker image" },
];

/** The list actions of the applications, and `add` for a new application of a source type. */
export function useApplications(items: Application[], update: Update, addButtonId: string) {
  const set = useCallback(
    (applications: Application[], op: ListOp) =>
      update((c) => reindexPreset({ ...c, applications }, "application", op)),
    [update],
  );
  const setItem = useCallback(
    (i: number, app: Application) =>
      update((c) => ({
        ...c,
        applications: c.applications.map((old, j) => (j === i ? app : old)),
      })),
    [update],
  );
  const list = useListActions({
    items,
    set,
    prefix: "applications",
    kind: "application",
    nameOf: (a) => a.name,
    rename: (a, name) => ({ ...a, name }),
    addButtonId,
  });
  const add = (type: Source["type"]) => {
    const base = Application.parse({});
    list.add({
      ...base,
      name: type === "docker" ? "app" : "web",
      source: withSourceType(base.source, type),
    });
  };
  return { list, add, setItem };
}

export const ApplicationList = memo(function ApplicationList({
  items,
  devExists,
  added,
  full,
  actions,
  onChange,
}: {
  items: Application[];
  devExists: boolean;
  added: number | undefined;
  full: boolean;
  actions: ItemActions;
  onChange: (index: number, app: Application) => void;
}) {
  return (
    <ul className="flex flex-col gap-3" aria-label="Applications">
      {items.map((app, i) => (
        <ApplicationItem
          // oxlint-disable-next-line react/no-array-index-key -- The items have no id. The position is the identity.
          key={i}
          app={app}
          index={i}
          count={items.length}
          devExists={devExists}
          canDuplicate={!full}
          defaultOpen={i === added || items.length === 1}
          actions={actions}
          onChange={onChange}
        />
      ))}
    </ul>
  );
});

const ApplicationItem = memo(function ApplicationItem({
  app,
  index,
  count,
  devExists,
  canDuplicate,
  defaultOpen,
  actions,
  onChange,
}: {
  app: Application;
  index: number;
  count: number;
  devExists: boolean;
  canDuplicate: boolean;
  defaultOpen: boolean;
  actions: ItemActions;
  onChange: (index: number, app: Application) => void;
}) {
  const id = `applications-${index}`;
  const source = app.source;
  return (
    <ItemCard
      id={id}
      tile={source.type}
      title={app.name}
      meta={`${app.environment} · ${describe(source)}${app.domain ? ` · ${app.domain.host}` : ""}`}
      kind="application"
      index={index}
      count={count}
      canDuplicate={canDuplicate}
      defaultOpen={defaultOpen}
      actions={actions}
    >
      <TextField
        id={`${id}-name`}
        label="Name"
        value={app.name}
        onChange={(name) => onChange(index, { ...app, name })}
        schema={NAME}
        format={FORMAT.name}
        help={["dokploy_application", "name"]}
      />
      <EnvironmentField
        id={`${id}-environment`}
        value={app.environment}
        devExists={devExists}
        onChange={(environment) => onChange(index, { ...app, environment })}
        resource="dokploy_application"
      />
      <div className="sm:col-span-2">
        <ChoiceField
          id={`${id}-source`}
          label="Source"
          value={source.type}
          onChange={(type) => onChange(index, { ...app, source: withSourceType(source, type) })}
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
            onChange={(image) => onChange(index, { ...app, source: { ...source, image } })}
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
            onChange={(next) => onChange(index, { ...app, source: next })}
          />
          <SelectField
            id={`${id}-build-type`}
            label="Build type"
            value={app.buildType}
            options={BUILD_TYPES}
            onChange={(buildType) => onChange(index, { ...app, buildType })}
            help={["dokploy_application", "build.type"]}
          />
        </>
      )}
      <DomainFields
        id={id}
        domain={app.domain}
        fallback={Domain.parse({ host: `${toLabel(app.name)}.example.com` })}
        onChange={(domain) => onChange(index, { ...app, domain })}
        extra={{ owner: `preset:applicationDomain:${index}`, preset: "applicationDomain" }}
      />
      <EnvVarsField id={id} vars={app.env} onChange={(env) => onChange(index, { ...app, env })} />
      <ExtraSettings
        id={`${id}-extra`}
        owner={`preset:application:${index}`}
        type="dokploy_application"
        preset="application"
        value={app.extra}
        update={(change) => onChange(index, { ...app, extra: change(app.extra) })}
      />
    </ItemCard>
  );
});
