import { memo, useCallback } from "react";

import { Compose, ComposeDomain, GitHubSource, GitLabSource, RawSource } from "@/lib/config";
import { type ListOp, reindexPreset } from "@/lib/resources/reindex";

import { ExtraSettings } from "./extra-settings";
import { ChoiceField, TextAreaField, TextField } from "./fields";
import { ItemCard, type ItemActions } from "./form-section";
import { type Update, useListActions } from "./list";
import { FORMAT } from "./messages";
import { DomainFields, EnvironmentField, GIT_DEFAULTS, GitFields, toLabel } from "./shared-fields";

const NAME = Compose.shape.name.unwrap().unwrap();
const COMPOSE_PATH = Compose.shape.composePath.unwrap().unwrap();
const COMPOSE_FILE = RawSource.shape.composeFile.unwrap().unwrap();

type Source = Compose["source"];

function withSourceType(prev: Source, type: Source["type"]): Source {
  const git =
    prev.type === "raw"
      ? GIT_DEFAULTS
      : { owner: prev.owner, repository: prev.repository, branch: prev.branch };
  if (type === "github") return GitHubSource.parse({ type, ...git });
  if (type === "gitlab") return GitLabSource.parse({ type, ...git });
  return RawSource.parse({ type });
}

function describe(c: Compose): string {
  if (c.source.type === "raw") return "inline compose file";
  return `${c.source.owner}/${c.source.repository} · ${c.composePath}`;
}

export const NEW_COMPOSES: { type: Source["type"]; label: string }[] = [
  { type: "raw", label: "Inline file" },
  { type: "github", label: "From GitHub" },
  { type: "gitlab", label: "From GitLab" },
];

/** The list actions of the compose services, and `add` for a new one of a source type. */
export function useComposes(items: Compose[], update: Update, addButtonId: string) {
  const set = useCallback(
    (composes: Compose[], op: ListOp) =>
      update((c) => reindexPreset({ ...c, composes }, "compose", op)),
    [update],
  );
  const setItem = useCallback(
    (i: number, item: Compose) =>
      update((c) => ({ ...c, composes: c.composes.map((old, j) => (j === i ? item : old)) })),
    [update],
  );
  const list = useListActions({
    items,
    set,
    prefix: "composes",
    kind: "compose service",
    nameOf: (c) => c.name,
    rename: (c, name) => ({ ...c, name }),
    addButtonId,
  });
  const add = (type: Source["type"]) => {
    const base = Compose.parse({});
    list.add({ ...base, source: withSourceType(base.source, type) });
  };
  return { list, add, setItem };
}

export const ComposeList = memo(function ComposeList({
  items,
  devExists,
  added,
  full,
  actions,
  onChange,
}: {
  items: Compose[];
  devExists: boolean;
  added: number | undefined;
  full: boolean;
  actions: ItemActions;
  onChange: (index: number, item: Compose) => void;
}) {
  return (
    <ul className="flex flex-col gap-3" aria-label="Compose services">
      {items.map((c, i) => (
        <ComposeItem
          // oxlint-disable-next-line react/no-array-index-key -- The items have no id. The position is the identity.
          key={i}
          c={c}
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

const ComposeItem = memo(function ComposeItem({
  c,
  index,
  count,
  devExists,
  canDuplicate,
  defaultOpen,
  actions,
  onChange,
}: {
  c: Compose;
  index: number;
  count: number;
  devExists: boolean;
  canDuplicate: boolean;
  defaultOpen: boolean;
  actions: ItemActions;
  onChange: (index: number, item: Compose) => void;
}) {
  const id = `composes-${index}`;
  const source = c.source;
  return (
    <ItemCard
      id={id}
      tile={source.type === "raw" ? "compose" : source.type}
      title={c.name}
      meta={`${c.environment} · ${describe(c)}${c.domain ? ` · ${c.domain.host}` : ""}`}
      kind="compose service"
      index={index}
      count={count}
      canDuplicate={canDuplicate}
      defaultOpen={defaultOpen}
      actions={actions}
    >
      <TextField
        id={`${id}-name`}
        label="Name"
        value={c.name}
        onChange={(name) => onChange(index, { ...c, name })}
        schema={NAME}
        format={FORMAT.name}
        help={["dokploy_compose", "name"]}
      />
      <EnvironmentField
        id={`${id}-environment`}
        value={c.environment}
        devExists={devExists}
        onChange={(environment) => onChange(index, { ...c, environment })}
        resource="dokploy_compose"
      />
      <div className="sm:col-span-2">
        <ChoiceField
          id={`${id}-source`}
          label="Source"
          value={source.type}
          onChange={(type) => onChange(index, { ...c, source: withSourceType(source, type) })}
          options={[
            { value: "raw", label: "Inline file", tile: "compose" },
            { value: "github", label: "GitHub", tile: "github" },
            { value: "gitlab", label: "GitLab", tile: "gitlab" },
          ]}
        />
      </div>
      {source.type === "raw" ? (
        <div className="sm:col-span-2">
          <TextAreaField
            id={`${id}-compose-file`}
            label="Compose file"
            value={source.composeFile}
            onChange={(composeFile) =>
              onChange(index, { ...c, source: { ...source, composeFile } })
            }
            schema={COMPOSE_FILE}
            help={["dokploy_compose", "raw.compose_file"]}
          />
        </div>
      ) : (
        <>
          <GitFields
            id={id}
            source={source}
            resource="dokploy_compose"
            onChange={(next) => onChange(index, { ...c, source: next })}
          />
          <TextField
            id={`${id}-compose-path`}
            label="Compose file path"
            value={c.composePath}
            onChange={(composePath) => onChange(index, { ...c, composePath })}
            schema={COMPOSE_PATH}
            format={FORMAT.oneLine}
            help={["dokploy_compose", "compose_path"]}
          />
        </>
      )}
      <DomainFields
        id={id}
        domain={c.domain}
        fallback={ComposeDomain.parse({
          host: `${toLabel(c.name)}.example.com`,
          port: 80,
        })}
        onChange={(domain) => onChange(index, { ...c, domain })}
        extra={{ owner: `preset:composeDomain:${index}`, preset: "composeDomain" }}
        serviceName={
          c.domain
            ? {
                value: c.domain.serviceName,
                onChange: (serviceName) =>
                  c.domain && onChange(index, { ...c, domain: { ...c.domain, serviceName } }),
              }
            : undefined
        }
      />
      <ExtraSettings
        id={`${id}-extra`}
        owner={`preset:compose:${index}`}
        type="dokploy_compose"
        preset="compose"
        value={c.extra}
        update={(change) => onChange(index, { ...c, extra: change(c.extra) })}
      />
    </ItemCard>
  );
});
