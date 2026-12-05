import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Compose,
  ComposeDomain,
  type Config,
  GitHubSource,
  GitLabSource,
  RawSource,
} from "@/lib/config";

import { ChoiceField, TextAreaField, TextField } from "./fields";
import { EmptyState, FormSection, ItemCard, MAX_ITEMS } from "./form-section";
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

const NEW: { type: Source["type"]; label: string }[] = [
  { type: "raw", label: "Inline file" },
  { type: "github", label: "From GitHub" },
  { type: "gitlab", label: "From GitLab" },
];

export function ComposeSection({ config, update }: { config: Config; update: Update }) {
  const items = config.composes;
  const set = (composes: Compose[]) => update((c) => ({ ...c, composes }));
  const list = useListActions({
    items,
    set,
    prefix: "composes",
    kind: "compose service",
    nameOf: (c) => c.name,
    rename: (c, name) => ({ ...c, name }),
    addButtonId: "composes-add-raw",
  });
  const setItem = (i: number, c: Compose) => set(items.map((old, j) => (j === i ? c : old)));
  const addButtons = NEW.map((n) => (
    <Button
      key={n.type}
      id={`composes-add-${n.type}`}
      variant="outline"
      size="sm"
      disabled={list.full}
      onClick={() => {
        const base = Compose.parse({});
        list.add({ ...base, source: withSourceType(base.source, n.type) });
      }}
      data-testid={`composes-add-${n.type}`}
    >
      <Plus aria-hidden="true" data-icon="inline-start" />
      {n.label}
    </Button>
  ));

  return (
    <FormSection
      id="composes"
      index={3}
      title="Compose services"
      summary={
        items.length === 0
          ? "Many containers from one compose file."
          : `${items.length} of ${MAX_ITEMS}. Each one can have a domain.`
      }
      actions={items.length > 0 ? addButtons : undefined}
    >
      {items.length === 0 ? (
        <EmptyState actions={addButtons}>
          A compose service runs a full docker-compose stack. Paste the file here, or point to a
          file in a GitHub or GitLab repository.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Compose services">
          {items.map((c, i) => {
            const id = `composes-${i}`;
            const source = c.source;
            return (
              <ItemCard
                // oxlint-disable-next-line react/no-array-index-key -- The items have no id. The position is the identity.
                key={i}
                id={id}
                tile={source.type === "raw" ? "compose" : source.type}
                title={c.name}
                meta={`${c.environment} · ${describe(c)}${c.domain ? ` · ${c.domain.host}` : ""}`}
                kind="compose service"
                index={i}
                count={items.length}
                canDuplicate={!list.full}
                defaultOpen={i === list.added || items.length === 1}
                actions={list.actions(i)}
              >
                <TextField
                  id={`${id}-name`}
                  label="Name"
                  value={c.name}
                  onChange={(name) => setItem(i, { ...c, name })}
                  schema={NAME}
                  format={FORMAT.name}
                  help={["dokploy_compose", "name"]}
                />
                <EnvironmentField
                  id={`${id}-environment`}
                  value={c.environment}
                  devExists={config.project.dev}
                  onChange={(environment) => setItem(i, { ...c, environment })}
                  resource="dokploy_compose"
                />
                <div className="sm:col-span-2">
                  <ChoiceField
                    id={`${id}-source`}
                    label="Source"
                    value={source.type}
                    onChange={(type) => setItem(i, { ...c, source: withSourceType(source, type) })}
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
                        setItem(i, { ...c, source: { ...source, composeFile } })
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
                      onChange={(next) => setItem(i, { ...c, source: next })}
                    />
                    <TextField
                      id={`${id}-compose-path`}
                      label="Compose file path"
                      value={c.composePath}
                      onChange={(composePath) => setItem(i, { ...c, composePath })}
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
                  onChange={(domain) => setItem(i, { ...c, domain })}
                  serviceName={
                    c.domain
                      ? {
                          value: c.domain.serviceName,
                          onChange: (serviceName) =>
                            c.domain && setItem(i, { ...c, domain: { ...c.domain, serviceName } }),
                        }
                      : undefined
                  }
                />
              </ItemCard>
            );
          })}
        </ul>
      )}
    </FormSection>
  );
}
