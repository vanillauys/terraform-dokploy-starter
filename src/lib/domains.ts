import type { TileKind } from "@/components/element-tile";
import type { Config } from "@/lib/config";

/** The parts of the build. Each part has one panel, one tile, and one Terraform file. */
export const DOMAIN_IDS = [
  "project",
  "services",
  "databases",
  "backups",
  "notifications",
  "resources",
] as const;
export type DomainId = (typeof DOMAIN_IDS)[number];

export interface Domain {
  id: DomainId;
  label: string;
  /** The builder method that the tile shows, for example `.databases()`. */
  method: string;
  file: string;
  tile: TileKind;
}

export const DOMAIN: Record<DomainId, Domain> = {
  project: {
    id: "project",
    label: "Project",
    method: "project",
    file: "project.tf",
    tile: "project",
  },
  services: {
    id: "services",
    label: "Services",
    method: "services",
    file: "services.tf",
    tile: "services",
  },
  databases: {
    id: "databases",
    label: "Databases",
    method: "databases",
    file: "databases.tf",
    tile: "databases",
  },
  backups: {
    id: "backups",
    label: "Backups",
    method: "backups",
    file: "backups.tf",
    tile: "backup",
  },
  notifications: {
    id: "notifications",
    label: "Notifications",
    method: "notifications",
    file: "notifications.tf",
    tile: "notifications",
  },
  resources: {
    id: "resources",
    label: "Resources",
    method: "resources",
    file: "resources.tf",
    tile: "resources",
  },
};

export const DOMAINS: readonly Domain[] = DOMAIN_IDS.map((id) => DOMAIN[id]);

/** What a tile shows about its part. `filled` is true when the part adds blocks to the build. */
export interface DomainStatus {
  text: string;
  filled: boolean;
  /** The count of blocks that the builder chain shows, for example `databases(6)`. */
  arg: string;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The status of each part of a config. */
export function domainStatus(config: Config): Record<DomainId, DomainStatus> {
  const apps = config.applications.length;
  const composes = config.composes.length;
  const dbs = config.databases.length;
  const targets = config.databases.filter((d) => d.backup && d.engine !== "redis").length;
  const notes = config.notifications.length;
  const lookups = config.resources.filter((r) => r.mode === "data").length;
  const extras = config.resources.length - lookups;
  const services = [
    apps > 0 ? plural(apps, "app", "apps") : "",
    composes > 0 ? plural(composes, "compose", "composes") : "",
  ].filter(Boolean);
  let backups = "Off";
  if (config.backups.enabled) {
    backups = targets === 0 ? "On, no database" : `On, ${plural(targets, "database", "databases")}`;
  }
  return {
    project: {
      text: config.project.dev ? "production and dev" : "production only",
      filled: true,
      arg: `"${config.project.name}"`,
    },
    services: {
      text: services.length === 0 ? "None yet" : services.join(", "),
      filled: apps + composes > 0,
      arg: apps + composes > 0 ? String(apps + composes) : "",
    },
    databases: {
      text: dbs === 0 ? "None yet" : plural(dbs, "database", "databases"),
      filled: dbs > 0,
      arg: dbs > 0 ? String(dbs) : "",
    },
    backups: {
      text: backups,
      filled: config.backups.enabled && targets > 0,
      arg: config.backups.enabled ? String(targets) : "",
    },
    notifications: {
      text: notes === 0 ? "None yet" : plural(notes, "channel", "channels"),
      filled: notes > 0,
      arg: notes > 0 ? String(notes) : "",
    },
    resources: {
      text:
        config.resources.length === 0
          ? "Any resource"
          : [
              extras > 0 ? plural(extras, "resource", "resources") : "",
              lookups > 0 ? plural(lookups, "data source", "data sources") : "",
            ]
              .filter(Boolean)
              .join(", "),
      filled: config.resources.length > 0,
      arg: config.resources.length > 0 ? String(config.resources.length) : "",
    },
  };
}

/** The part that a form field belongs to, from the start of its id. */
export function domainOfField(id: string): DomainId | undefined {
  const head = id.split("-")[0];
  switch (head) {
    case "project":
    case "github":
    case "gitlab":
      return "project";
    case "applications":
    case "composes":
      return "services";
    case "databases":
    case "backups":
    case "notifications":
    case "resources":
      return head;
    default:
      return undefined;
  }
}
