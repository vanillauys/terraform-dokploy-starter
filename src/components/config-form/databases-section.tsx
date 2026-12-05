import { Plus } from "lucide-react";

import { ElementTile, TILES } from "@/components/element-tile";
import { Button } from "@/components/ui/button";
import { type Config, Database, type DatabaseEngine, DatabaseEngine as Engine } from "@/lib/config";

import { ChoiceField, SwitchField, TextField } from "./fields";
import { EmptyState, FormSection, ItemCard, MAX_ITEMS } from "./form-section";
import { type Update, useListActions } from "./list";
import { FORMAT } from "./messages";
import { EnvironmentField } from "./shared-fields";

const NAME = Database.shape.name.unwrap().unwrap();
const DATABASE_NAME = Database.shape.databaseName.unwrap().unwrap();
const USER = Database.shape.user.unwrap().unwrap();
const IMAGE = Database.shape.dockerImage.unwrap().unwrap();

export const ENGINES = Engine.unwrap().unwrap().options;

const CREATES_DATABASE = new Set<DatabaseEngine>(["postgres", "mysql", "mariadb"]);

export function DatabasesSection({ config, update }: { config: Config; update: Update }) {
  const items = config.databases;
  const set = (databases: Database[]) => update((c) => ({ ...c, databases }));
  const list = useListActions({
    items,
    set,
    prefix: "databases",
    kind: "database",
    nameOf: (d) => d.name,
    rename: (d, name) => ({ ...d, name }),
    addButtonId: "databases-add-postgres",
  });
  const setItem = (i: number, d: Database) => set(items.map((old, j) => (j === i ? d : old)));
  const addButtons = ENGINES.map((engine) => (
    <Button
      key={engine}
      id={`databases-add-${engine}`}
      variant="outline"
      size="sm"
      disabled={list.full}
      onClick={() => list.add({ ...Database.parse({}), engine, name: engine })}
      data-testid={`databases-add-${engine}`}
      aria-label={`Add a ${TILES[engine].name} database`}
    >
      <ElementTile kind={engine} size="sm" />
      {TILES[engine].name}
    </Button>
  ));

  return (
    <FormSection
      id="databases"
      index={4}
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
          {items.map((d, i) => {
            const id = `databases-${i}`;
            const resource = `dokploy_${d.engine}`;
            return (
              <ItemCard
                // oxlint-disable-next-line react/no-array-index-key -- The items have no id. The position is the identity.
                key={i}
                id={id}
                tile={d.engine}
                title={d.name}
                meta={`${TILES[d.engine].name} · ${d.environment}${d.backup && config.backups.enabled && d.engine !== "redis" ? " · backed up" : ""}`}
                kind="database"
                index={i}
                count={items.length}
                canDuplicate={!list.full}
                defaultOpen={i === list.added || items.length === 1}
                actions={list.actions(i)}
              >
                <div className="sm:col-span-2">
                  <ChoiceField
                    id={`${id}-engine`}
                    label="Engine"
                    value={d.engine}
                    onChange={(engine) => setItem(i, { ...d, engine })}
                    options={ENGINES.map((e) => ({ value: e, label: TILES[e].name, tile: e }))}
                  />
                </div>
                <TextField
                  id={`${id}-name`}
                  label="Name"
                  value={d.name}
                  onChange={(name) => setItem(i, { ...d, name })}
                  schema={NAME}
                  format={FORMAT.name}
                  help={[resource, "name"]}
                />
                <EnvironmentField
                  id={`${id}-environment`}
                  value={d.environment}
                  devExists={config.project.dev}
                  onChange={(environment) => setItem(i, { ...d, environment })}
                  resource={resource}
                />
                {d.engine !== "redis" && (
                  <>
                    <TextField
                      id={`${id}-database-name`}
                      label="Database name"
                      value={d.databaseName}
                      onChange={(databaseName) => setItem(i, { ...d, databaseName })}
                      schema={DATABASE_NAME}
                      format={FORMAT.slug}
                      help={
                        CREATES_DATABASE.has(d.engine)
                          ? [resource, "database_name"]
                          : ["dokploy_backup", "database"]
                      }
                      description={
                        CREATES_DATABASE.has(d.engine)
                          ? undefined
                          : "The backup dumps this database."
                      }
                    />
                    <TextField
                      id={`${id}-user`}
                      label="User"
                      value={d.user}
                      onChange={(user) => setItem(i, { ...d, user })}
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
                  onChange={(dockerImage) => setItem(i, { ...d, dockerImage })}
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
                      onChange={(backup) => setItem(i, { ...d, backup })}
                      description={
                        config.backups.enabled ? undefined : "Turn on S3 backups below to use it."
                      }
                    />
                  </div>
                )}
              </ItemCard>
            );
          })}
        </ul>
      )}
    </FormSection>
  );
}
