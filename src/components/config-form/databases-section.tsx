import { Plus } from "lucide-react";
import { memo, useCallback } from "react";

import { ElementTile, TILES } from "@/components/element-tile";
import { Button } from "@/components/ui/button";
import { Database, type DatabaseEngine, DatabaseEngine as Engine } from "@/lib/config";
import { type ListOp, reindexPreset } from "@/lib/resources/reindex";

import { ExtraSettings } from "./extra-settings";
import { ChoiceField, SwitchField, TextField } from "./fields";
import {
  EmptyState,
  FormSection,
  ItemCard,
  type ItemActions,
  MAX_ITEMS,
  withArticle,
} from "./form-section";
import { type Update, useListActions } from "./list";
import { FORMAT } from "./messages";
import { EnvironmentField } from "./shared-fields";

const NAME = Database.shape.name.unwrap().unwrap();
const DATABASE_NAME = Database.shape.databaseName.unwrap().unwrap();
const USER = Database.shape.user.unwrap().unwrap();
const IMAGE = Database.shape.dockerImage.unwrap().unwrap();

export const ENGINES = Engine.unwrap().unwrap().options;

const CREATES_DATABASE = new Set<DatabaseEngine>(["postgres", "mysql", "mariadb"]);

export const DatabasesSection = memo(function DatabasesSection({
  items,
  devExists,
  backupsEnabled,
  update,
}: {
  items: Database[];
  devExists: boolean;
  backupsEnabled: boolean;
  update: Update;
}) {
  const set = useCallback(
    (databases: Database[], op: ListOp) =>
      update((c) => reindexPreset({ ...c, databases }, "database", op)),
    [update],
  );
  const setItem = useCallback(
    (i: number, d: Database) =>
      update((c) => ({ ...c, databases: c.databases.map((old, j) => (j === i ? d : old)) })),
    [update],
  );
  const list = useListActions({
    items,
    set,
    prefix: "databases",
    kind: "database",
    nameOf: (d) => d.name,
    rename: (d, name) => ({ ...d, name }),
    addButtonId: "databases-add-postgres",
  });
  const addButtons = ENGINES.map((engine) => (
    <Button
      key={engine}
      id={`databases-add-${engine}`}
      variant="outline"
      size="sm"
      disabled={list.full}
      onClick={() => list.add({ ...Database.parse({}), engine, name: engine })}
      data-testid={`databases-add-${engine}`}
      aria-label={`Add ${withArticle(TILES[engine].name)} database`}
    >
      <ElementTile kind={engine} size="sm" />
      {TILES[engine].name}
    </Button>
  ));

  return (
    <FormSection
      id="databases"
      index={3}
      title="Databases"
      summary={
        items.length === 0
          ? "Managed database services, with passwords as secrets."
          : `${items.length} of ${MAX_ITEMS}. Each password is a sensitive variable.`
      }
      actions={
        items.length > 0 ? (
          <Button
            id="databases-add"
            variant="outline"
            size="sm"
            disabled={list.full}
            onClick={() => list.add({ ...Database.parse({}), name: "db" })}
            data-testid="databases-add"
          >
            <Plus aria-hidden="true" data-icon="inline-start" />
            Add a database
          </Button>
        ) : undefined
      }
    >
      {items.length === 0 ? (
        <EmptyState actions={addButtons}>
          Pick an engine. The files make the database and send its password to a write-only
          argument, so the password never goes into the Terraform state.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Databases">
          {items.map((d, i) => (
            <DatabaseItem
              // oxlint-disable-next-line react/no-array-index-key -- The items have no id. The position is the identity.
              key={i}
              d={d}
              index={i}
              count={items.length}
              devExists={devExists}
              backupsEnabled={backupsEnabled}
              canDuplicate={!list.full}
              defaultOpen={i === list.added || items.length === 1}
              actions={list.actions}
              onChange={setItem}
            />
          ))}
        </ul>
      )}
    </FormSection>
  );
});

const ENGINE_OPTIONS = ENGINES.map((e) => ({ value: e, label: TILES[e].name, tile: e }));

const DatabaseItem = memo(function DatabaseItem({
  d,
  index,
  count,
  devExists,
  backupsEnabled,
  canDuplicate,
  defaultOpen,
  actions,
  onChange,
}: {
  d: Database;
  index: number;
  count: number;
  devExists: boolean;
  backupsEnabled: boolean;
  canDuplicate: boolean;
  defaultOpen: boolean;
  actions: ItemActions;
  onChange: (index: number, d: Database) => void;
}) {
  const id = `databases-${index}`;
  const resource = `dokploy_${d.engine}`;
  return (
    <ItemCard
      id={id}
      tile={d.engine}
      title={d.name}
      meta={`${TILES[d.engine].name} · ${d.environment}${d.backup && backupsEnabled && d.engine !== "redis" ? " · backed up" : ""}`}
      kind="database"
      index={index}
      count={count}
      canDuplicate={canDuplicate}
      defaultOpen={defaultOpen}
      actions={actions}
    >
      <div className="sm:col-span-2">
        <ChoiceField
          id={`${id}-engine`}
          label="Engine"
          value={d.engine}
          onChange={(engine) => onChange(index, { ...d, engine })}
          options={ENGINE_OPTIONS}
        />
      </div>
      <TextField
        id={`${id}-name`}
        label="Name"
        value={d.name}
        onChange={(name) => onChange(index, { ...d, name })}
        schema={NAME}
        format={FORMAT.name}
        help={[resource, "name"]}
      />
      <EnvironmentField
        id={`${id}-environment`}
        value={d.environment}
        devExists={devExists}
        onChange={(environment) => onChange(index, { ...d, environment })}
        resource={resource}
      />
      {d.engine !== "redis" && (
        <>
          <TextField
            id={`${id}-database-name`}
            label="Database name"
            value={d.databaseName}
            onChange={(databaseName) => onChange(index, { ...d, databaseName })}
            schema={DATABASE_NAME}
            format={FORMAT.slug}
            help={
              CREATES_DATABASE.has(d.engine)
                ? [resource, "database_name"]
                : ["dokploy_backup", "database"]
            }
            description={
              CREATES_DATABASE.has(d.engine) ? undefined : "The backup dumps this database."
            }
          />
          <TextField
            id={`${id}-user`}
            label="User"
            value={d.user}
            onChange={(user) => onChange(index, { ...d, user })}
            schema={USER}
            format={FORMAT.slug}
            help={[resource, "database_user"]}
          />
        </>
      )}
      <TextField
        id={`${id}-docker-image`}
        label="Docker image"
        value={d.dockerImage}
        placeholder="The provider default"
        onChange={(dockerImage) => onChange(index, { ...d, dockerImage })}
        schema={IMAGE}
        format={FORMAT.image}
        help={[resource, "docker_image"]}
      />
      {d.engine !== "redis" && (
        <div className="self-end pb-1">
          <SwitchField
            id={`${id}-backup`}
            label="Back up to S3"
            checked={d.backup}
            onChange={(backup) => onChange(index, { ...d, backup })}
            description={
              backupsEnabled ? undefined : "Turn on S3 backups in the Backups part to use it."
            }
          />
        </div>
      )}
      <ExtraSettings
        id={`${id}-extra`}
        owner={`preset:database:${index}`}
        type={resource}
        preset="database"
        value={d.extra}
        update={(change) => onChange(index, { ...d, extra: change(d.extra) })}
      />
    </ItemCard>
  );
});
