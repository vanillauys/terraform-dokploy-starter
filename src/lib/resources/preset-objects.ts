import type { Config } from "@/lib/config";

import type { Attributes } from "./model";

/** A block that the preset part of a config writes, and that can take more attributes through `extra`. */
export type PresetObject =
  | { kind: "project" }
  /** The `dev` environment. It exists when `project.dev` is true. */
  | { kind: "environment" }
  | { kind: "application"; index: number }
  | { kind: "applicationDomain"; index: number }
  | { kind: "compose"; index: number }
  | { kind: "composeDomain"; index: number }
  | { kind: "database"; index: number }
  | { kind: "destination" }
  /** Each `dokploy_backup` block. The same extra attributes apply to all of them. */
  | { kind: "backup" }
  | { kind: "notification"; index: number };

export type PresetObjectKind = PresetObject["kind"];

const SOURCES = ["github", "gitlab", "bitbucket", "gitea", "azure_devops", "git"];
const EVENTS = [
  "app_deploy",
  "app_build_error",
  "database_backup",
  "volume_backup",
  "dokploy_backup",
  "dokploy_restart",
  "docker_cleanup",
  "server_threshold",
];
const DOMAIN = [
  "application_id",
  "compose_id",
  "service_name",
  "host",
  "port",
  "https",
  "certificate_type",
];

/**
 * The attributes that the preset form controls, for each kind of preset object. An extra attribute
 * with one of these names loses to the preset, and the generator reports a problem. A secret name
 * covers its write-only companions too.
 */
export const PRESET_MANAGED: Readonly<Record<PresetObjectKind, readonly string[]>> = {
  project: ["name", "description"],
  environment: ["project_id", "name"],
  application: ["name", "environment_id", ...SOURCES, "docker", "build", "env"],
  applicationDomain: DOMAIN,
  compose: ["name", "environment_id", "compose_path", ...SOURCES, "raw"],
  composeDomain: DOMAIN,
  database: [
    "name",
    "environment_id",
    "database_name",
    "database_user",
    "docker_image",
    "database_password",
    "database_root_password",
  ],
  destination: [
    "name",
    "provider_name",
    "endpoint",
    "bucket",
    "region",
    "access_key",
    "secret_access_key",
  ],
  backup: [
    "service_id",
    "service_type",
    "database",
    "prefix",
    "cron_expression",
    "destination_id",
    "keep_latest_count",
  ],
  notification: [
    "name",
    "webhook_url",
    "channel",
    "smtp_server",
    "smtp_port",
    "username",
    "from_address",
    "to_addresses",
    "password",
    ...EVENTS,
  ],
};

/** Returns the resource type of a preset object, or undefined when the config does not hold it. */
export function presetObjectType(config: Config, object: PresetObject): string | undefined {
  switch (object.kind) {
    case "project":
      return "dokploy_project";
    case "environment":
      return config.project.dev ? "dokploy_environment" : undefined;
    case "application":
      return config.applications[object.index] ? "dokploy_application" : undefined;
    case "applicationDomain":
      return config.applications[object.index]?.domain ? "dokploy_domain" : undefined;
    case "compose":
      return config.composes[object.index] ? "dokploy_compose" : undefined;
    case "composeDomain":
      return config.composes[object.index]?.domain ? "dokploy_domain" : undefined;
    case "database": {
      const db = config.databases[object.index];
      return db ? `dokploy_${db.engine}` : undefined;
    }
    case "destination":
      return "dokploy_destination";
    case "backup":
      return "dokploy_backup";
    case "notification": {
      const n = config.notifications[object.index];
      return n ? `dokploy_${n.type}_notification` : undefined;
    }
  }
}

/** Returns the extra attributes of a preset object. */
export function presetObjectExtra(config: Config, object: PresetObject): Attributes | undefined {
  switch (object.kind) {
    case "project":
      return config.project.extra;
    case "environment":
      return config.project.devExtra;
    case "application":
      return config.applications[object.index]?.extra;
    case "applicationDomain":
      return config.applications[object.index]?.domain?.extra;
    case "compose":
      return config.composes[object.index]?.extra;
    case "composeDomain":
      return config.composes[object.index]?.domain?.extra;
    case "database":
      return config.databases[object.index]?.extra;
    case "destination":
      return config.backups.destinationExtra;
    case "backup":
      return config.backups.backupExtra;
    case "notification":
      return config.notifications[object.index]?.extra;
  }
}

/** Lists each preset object of a config that can take extra attributes. */
export function presetObjects(config: Config): PresetObject[] {
  const out: PresetObject[] = [{ kind: "project" }];
  if (config.project.dev) out.push({ kind: "environment" });
  config.applications.forEach((app, index) => {
    out.push({ kind: "application", index });
    if (app.domain) out.push({ kind: "applicationDomain", index });
  });
  config.composes.forEach((c, index) => {
    out.push({ kind: "compose", index });
    if (c.domain) out.push({ kind: "composeDomain", index });
  });
  config.databases.forEach((_, index) => out.push({ kind: "database", index }));
  if (config.backups.enabled) out.push({ kind: "destination" }, { kind: "backup" });
  config.notifications.forEach((_, index) => out.push({ kind: "notification", index }));
  return out;
}
