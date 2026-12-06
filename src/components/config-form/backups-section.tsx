import { memo } from "react";

import { ElementTile } from "@/components/element-tile";
import { Backups } from "@/lib/config";

import { ExtraSettings } from "./extra-settings";
import { NumberField, SwitchField, TextField } from "./fields";
import { FormSection } from "./form-section";
import type { Update } from "./list";
import { FORMAT } from "./messages";

const NAME = Backups.shape.destinationName.unwrap().unwrap();
const PROVIDER = Backups.shape.providerName.unwrap().unwrap();
const ENDPOINT = Backups.shape.endpoint.unwrap().unwrap();
const BUCKET = Backups.shape.bucket.unwrap().unwrap();
const REGION = Backups.shape.region.unwrap().unwrap();
const SCHEDULE = Backups.shape.schedule.unwrap().unwrap();
const KEEP = Backups.shape.keepLatestCount.unwrap().unwrap();

export const BackupsSection = memo(function BackupsSection({
  backups: b,
  targets,
  update,
}: {
  backups: Backups;
  /** The count of databases with backups on. */
  targets: number;
  update: Update;
}) {
  const set = (next: Partial<Backups>) =>
    update((c) => ({ ...c, backups: { ...c.backups, ...next } }));

  let summary = "Nightly database dumps to an S3 bucket.";
  if (b.enabled) {
    summary =
      targets === 0
        ? "On, but no database has backups on yet."
        : `${targets} ${targets === 1 ? "database backs" : "databases back"} up on "${b.schedule}".`;
  }

  return (
    <FormSection id="backups" index={4} title="Backups" summary={summary}>
      <div className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-xs">
        <div className="flex items-start gap-3">
          <ElementTile kind="backup" />
          <SwitchField
            id="backups-enabled"
            label="Back up databases to S3"
            checked={b.enabled}
            onChange={(enabled) => set({ enabled })}
            description="Adds a dokploy_destination and one dokploy_backup for each database with backups on. Redis has no backups."
          />
        </div>
        {b.enabled && (
          <div className="grid motion-preset-fade gap-4 border-t pt-4 sm:grid-cols-2">
            <TextField
              id="backups-destination-name"
              label="Destination name"
              value={b.destinationName}
              onChange={(destinationName) => set({ destinationName })}
              schema={NAME}
              format={FORMAT.name}
              help={["dokploy_destination", "name"]}
            />
            <TextField
              id="backups-provider-name"
              label="Storage provider"
              value={b.providerName}
              onChange={(providerName) => set({ providerName })}
              schema={PROVIDER}
              format={FORMAT.oneLine}
              help={["dokploy_destination", "provider_name"]}
            />
            <div className="sm:col-span-2">
              <TextField
                id="backups-endpoint"
                label="S3 endpoint"
                value={b.endpoint}
                inputMode="url"
                onChange={(endpoint) => set({ endpoint })}
                schema={ENDPOINT}
                format={FORMAT.url}
                help={["dokploy_destination", "endpoint"]}
              />
            </div>
            <TextField
              id="backups-bucket"
              label="Bucket"
              value={b.bucket}
              onChange={(bucket) => set({ bucket })}
              schema={BUCKET}
              format={FORMAT.slug}
              help={["dokploy_destination", "bucket"]}
            />
            <TextField
              id="backups-region"
              label="Region"
              value={b.region}
              onChange={(region) => set({ region })}
              schema={REGION}
              format={FORMAT.slug}
              help={["dokploy_destination", "region"]}
            />
            <TextField
              id="backups-schedule"
              label="Schedule (cron)"
              value={b.schedule}
              onChange={(schedule) => set({ schedule })}
              schema={SCHEDULE}
              format={FORMAT.cron}
              help={["dokploy_backup", "cron_expression"]}
            />
            <NumberField
              id="backups-keep"
              label="Dumps to keep"
              value={b.keepLatestCount}
              onChange={(keepLatestCount) => set({ keepLatestCount })}
              schema={KEEP}
              help={["dokploy_backup", "keep_latest_count"]}
            />
            <ExtraSettings
              id="backups-destination-extra"
              owner="preset:destination"
              type="dokploy_destination"
              preset="destination"
              value={b.destinationExtra}
              update={(change) =>
                update((c) => ({
                  ...c,
                  backups: { ...c.backups, destinationExtra: change(c.backups.destinationExtra) },
                }))
              }
              label="More destination settings"
            />
            <ExtraSettings
              id="backups-backup-extra"
              owner="preset:backup"
              type="dokploy_backup"
              preset="backup"
              value={b.backupExtra}
              update={(change) =>
                update((c) => ({
                  ...c,
                  backups: { ...c.backups, backupExtra: change(c.backups.backupExtra) },
                }))
              }
              label="More backup settings"
            />
          </div>
        )}
      </div>
    </FormSection>
  );
});
