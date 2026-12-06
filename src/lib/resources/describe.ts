import type { ProviderSchema } from "@/lib/schema";

import { exampleAttributePaths } from "./fixtures";
import type { PresetTargetKind, ResourceMode } from "./model";
import { PRESET_MANAGED, type PresetObjectKind } from "./preset-objects";
import { ENUMS, rulesFor, type ValidatorRule } from "./rules";
import { type SchemaAttribute, type SchemaAttributes, schemaAttributes } from "./tree";

export type ValueKind = "string" | "number" | "bool";
/** `objects` is a list or a set of nested objects. `unsupported` is a type that this model cannot express. */
export type AttributeKind =
  | ValueKind
  | "list"
  | "set"
  | "map"
  | "object"
  | "objects"
  | "unsupported";

/** How the generator writes a secret for an attribute. */
export type SecretMode =
  /** To the `<name>_wo` companion from a sensitive, ephemeral variable, with `<name>_wo_version = 1`. */
  | "write-only"
  /** To the attribute itself from a sensitive variable. Terraform keeps the value in the state. */
  | "sensitive";

export interface ReferenceSuggestion {
  /** The block types whose attribute fits, for example `dokploy_environment` or `data.dokploy_github_provider`. */
  types: string[];
  /** The attribute of the target to use, usually `id`. */
  attribute: string;
  /** The kinds of preset objects that fit. */
  presets: PresetTargetKind[];
  /** Set when a sibling attribute selects the target type, for example `service_type`. */
  discriminator?: { attribute: string; types: Readonly<Record<string, string>> };
}

export interface AttributeDescription {
  name: string;
  /** The path from the block, for example `["swarm", "update_config", "order"]`. */
  path: string[];
  kind: AttributeKind;
  /** The element kind of a list, a set, or a map. */
  element: ValueKind | null;
  /** True when the schema or a provider rule requires the attribute. A required secret is required here. */
  required: boolean;
  optional: boolean;
  computed: boolean;
  /** False for a computed-only attribute and for a write-only companion. The form hides it. */
  settable: boolean;
  sensitive: boolean;
  deprecated: boolean;
  /** Not null when the form must ask for a secret instead of a literal value. */
  secret: SecretMode | null;
  /** The companions that the generator writes for a write-only secret. */
  writeOnly: { attribute: string; version: string | null } | null;
  /** For a `<name>_wo` or a `<name>_wo_version` attribute: the attribute that the form shows instead. */
  companionOf: string | null;
  description: string;
  enum: readonly string[] | null;
  reference: ReferenceSuggestion | null;
  /** The form order: `required` first, then `common` (used by the example), then `other`. */
  group: "required" | "common" | "other";
  /** True when the preset form controls the attribute (see `describeResource` options). */
  managed: boolean;
  minItems: number | null;
  maxItems: number | null;
  /** The nested attributes of an `object` or `objects` kind, in form order. */
  attributes: AttributeDescription[];
}

export interface ResourceTypeInfo {
  type: string;
  mode: ResourceMode;
  title: string;
  category: Category;
  /** The first sentence of the provider description. */
  summary: string;
}

export interface ResourceDescription extends ResourceTypeInfo {
  description: string;
  deprecated: boolean;
  /** Every attribute of the block in form order. Filter on `settable` for the form. */
  attributes: AttributeDescription[];
  rules: readonly ValidatorRule[];
}

export const CATEGORIES = [
  "Services",
  "Service settings",
  "Projects",
  "Backups",
  "Notifications",
  "Git providers",
  "Infrastructure",
  "Organization",
  "Integrations",
] as const;
export type Category = (typeof CATEGORIES)[number];

const TITLES: Readonly<Record<string, string>> = {
  dokploy_ai: "AI provider",
  dokploy_api_key: "API key",
  dokploy_libsql: "libSQL database",
  dokploy_mariadb: "MariaDB database",
  dokploy_mongo: "MongoDB database",
  dokploy_mysql: "MySQL database",
  dokploy_postgres: "PostgreSQL database",
  dokploy_redis: "Redis database",
  dokploy_ssh_key: "SSH key",
  dokploy_github_provider: "GitHub provider",
  dokploy_gitlab_provider: "GitLab provider",
  dokploy_gitea_provider: "Gitea provider",
  dokploy_bitbucket_provider: "Bitbucket provider",
  dokploy_ntfy_notification: "ntfy notification",
  dokploy_teams_notification: "Microsoft Teams notification",
  dokploy_web_server_backup: "Dokploy server backup",
  dokploy_web_server_settings: "Dokploy server settings",
};

const CATEGORY_OF: Readonly<Record<string, Category>> = {
  dokploy_application: "Services",
  dokploy_compose: "Services",
  dokploy_postgres: "Services",
  dokploy_mysql: "Services",
  dokploy_mariadb: "Services",
  dokploy_mongo: "Services",
  dokploy_redis: "Services",
  dokploy_libsql: "Services",
  dokploy_domain: "Service settings",
  dokploy_port: "Service settings",
  dokploy_redirect: "Service settings",
  dokploy_security: "Service settings",
  dokploy_mount: "Service settings",
  dokploy_patch: "Service settings",
  dokploy_environment_variables: "Service settings",
  dokploy_schedule: "Service settings",
  dokploy_project: "Projects",
  dokploy_environment: "Projects",
  dokploy_tag: "Projects",
  dokploy_backup: "Backups",
  dokploy_volume_backup: "Backups",
  dokploy_web_server_backup: "Backups",
  dokploy_destination: "Backups",
  dokploy_server: "Infrastructure",
  dokploy_ssh_key: "Infrastructure",
  dokploy_network: "Infrastructure",
  dokploy_certificate: "Infrastructure",
  dokploy_registry: "Infrastructure",
  dokploy_web_server_settings: "Infrastructure",
  dokploy_organization: "Organization",
  dokploy_user: "Organization",
  dokploy_user_permissions: "Organization",
  dokploy_api_key: "Organization",
};

function category(type: string): Category {
  const known = CATEGORY_OF[type];
  if (known !== undefined) return known;
  if (type.endsWith("_notification")) return "Notifications";
  if (/^dokploy_(github|gitlab|gitea|bitbucket)_provider$/.test(type)) return "Git providers";
  return "Integrations";
}

function title(type: string): string {
  const known = TITLES[type];
  if (known !== undefined) return known;
  const words = type.replace(/^dokploy_/, "").split("_");
  const text = words.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The first sentence of a description, without Markdown notes. */
function summary(description: string): string {
  const first = description.split("\n")[0] ?? "";
  const end = first.search(/\.(\s|$)/);
  return end === -1 ? first.trim() : first.slice(0, end + 1).trim();
}

const SERVICE_TYPES: Readonly<Record<string, string>> = {
  application: "dokploy_application",
  compose: "dokploy_compose",
  postgres: "dokploy_postgres",
  mysql: "dokploy_mysql",
  mariadb: "dokploy_mariadb",
  mongo: "dokploy_mongo",
  redis: "dokploy_redis",
  libsql: "dokploy_libsql",
};
const DATABASE_TYPES = [
  "dokploy_postgres",
  "dokploy_mysql",
  "dokploy_mariadb",
  "dokploy_mongo",
  "dokploy_redis",
  "dokploy_libsql",
];
const SERVICES = ["dokploy_application", "dokploy_compose", ...DATABASE_TYPES];
const GIT_PROVIDERS = [
  "dokploy_gitlab_provider",
  "dokploy_gitea_provider",
  "dokploy_bitbucket_provider",
  "dokploy_github_provider",
];

type ForeignKey = Omit<ReferenceSuggestion, "types"> & { types: string[] };

const fk = (types: string[], presets: PresetTargetKind[] = [], attribute = "id"): ForeignKey => ({
  types,
  presets,
  attribute,
});

/** The foreign keys of the provider, by attribute name. A `*_ids` set takes the same targets as its item. */
const FOREIGN_KEYS: Readonly<Record<string, ForeignKey>> = {
  environment_id: fk(["dokploy_environment"], ["environment"]),
  environment_ids: fk(["dokploy_environment"], ["environment"]),
  accessed_environments: fk(["dokploy_environment"], ["environment"]),
  project_id: fk(["dokploy_project"], ["project"]),
  accessed_projects: fk(["dokploy_project"], ["project"]),
  application_id: fk(["dokploy_application"], ["application"]),
  compose_id: fk(["dokploy_compose"], ["compose"]),
  destination_id: fk(["dokploy_destination"], ["destination"]),
  server_id: fk(["dokploy_server"]),
  build_server_id: fk(["dokploy_server"]),
  accessed_servers: fk(["dokploy_server"]),
  ssh_key_id: fk(["dokploy_ssh_key"]),
  registry_id: fk(["dokploy_registry"]),
  build_registry_id: fk(["dokploy_registry"]),
  github_id: fk(["dokploy_github_provider"], ["github"]),
  gitlab_id: fk(["dokploy_gitlab_provider"], ["gitlab"]),
  bitbucket_id: fk(["dokploy_bitbucket_provider"]),
  gitea_id: fk(["dokploy_gitea_provider"]),
  network_ids: fk(["dokploy_network"]),
  tag_ids: fk(["dokploy_tag"]),
  telemetry_provider_ids: fk(["dokploy_telemetry_provider"]),
  user_id: fk(["dokploy_user"]),
  accessed_services: fk(SERVICES, ["application", "compose", "database"]),
  accessed_git_providers: fk(GIT_PROVIDERS, ["github", "gitlab"], "git_provider_id"),
  service_id: {
    ...fk(SERVICES, ["application", "compose", "database"]),
    discriminator: { attribute: "service_type", types: SERVICE_TYPES },
  },
};

/** The `service_id` of a schedule can also point to a server, and `schedule_type` selects the type. */
const SCHEDULE_SERVICE: ForeignKey = {
  ...fk(["dokploy_application", "dokploy_compose", "dokploy_server"], ["application", "compose"]),
  discriminator: {
    attribute: "schedule_type",
    types: {
      application: "dokploy_application",
      compose: "dokploy_compose",
      server: "dokploy_server",
    },
  },
};

/**
 * The `*_id` attributes that hold an id from outside Dokploy, by `type.path`. They take a literal or
 * a variable, not a reference.
 */
export const EXTERNAL_IDS: ReadonlySet<string> = new Set([
  "dokploy_application.gitlab.project_id",
  "dokploy_compose.gitlab.project_id",
  "dokploy_gitea_provider.client_id",
  "dokploy_gitlab_provider.application_id",
  "dokploy_telegram_notification.chat_id",
  "dokploy_telegram_notification.message_thread_id",
  "dokploy_vault_provider.aws.access_key_id",
  "dokploy_vault_provider.aws_parameter_store.access_key_id",
  "dokploy_vault_provider.azure.client_id",
  "dokploy_vault_provider.azure.tenant_id",
  "dokploy_vault_provider.infisical.client_id",
  "dokploy_vault_provider.infisical.project_id",
  "dokploy_vault_provider.phase.app_id",
  "dokploy_vault_provider.scaleway.project_id",
]);

const looksLikeId = (name: string) => /_ids?$/.test(name) || name.startsWith("accessed_");

/** Returns the foreign key of an attribute, or null when it is not one. */
function foreignKey(
  schema: ProviderSchema,
  type: string,
  mode: ResourceMode,
  path: string[],
): ReferenceSuggestion | null {
  const name = path.at(-1) ?? "";
  if (EXTERNAL_IDS.has(`${type}.${path.join(".")}`)) return null;
  if (mode === "data" && path.length === 1 && name === "id") return null;
  const key =
    type === "dokploy_schedule" && name === "service_id" ? SCHEDULE_SERVICE : FOREIGN_KEYS[name];
  if (key === undefined) return null;
  const types = key.types.flatMap((t) => [
    ...(t in schema.resource_schemas ? [t] : []),
    ...(t in schema.data_source_schemas ? [`data.${t}`] : []),
  ]);
  return { ...key, types };
}

export interface ForeignKeyEntry {
  type: string;
  mode: ResourceMode;
  path: string;
  reference: ReferenceSuggestion | null;
}

/**
 * Classifies each settable attribute that looks like an id (`*_id`, `*_ids`, `accessed_*`) of each
 * resource and data source: `mapped` has a reference, `external` holds an id from outside Dokploy,
 * and `unmapped` is neither.
 */
export function foreignKeyMap(schema: ProviderSchema): {
  mapped: ForeignKeyEntry[];
  external: ForeignKeyEntry[];
  unmapped: ForeignKeyEntry[];
} {
  const out = {
    mapped: [] as ForeignKeyEntry[],
    external: [] as ForeignKeyEntry[],
    unmapped: [] as ForeignKeyEntry[],
  };
  const walk = (
    type: string,
    mode: ResourceMode,
    attributes: SchemaAttributes | undefined,
    prefix: string[],
  ) => {
    for (const [name, a] of Object.entries(attributes ?? {})) {
      const path = [...prefix, name];
      if (a.nested) {
        walk(type, mode, a.nested.attributes, path);
        continue;
      }
      if (!(a.required || a.optional) || !looksLikeId(name)) continue;
      if (mode === "data" && path.length === 1 && name === "id") continue;
      const reference = foreignKey(schema, type, mode, path);
      const entry = { type, mode, path: path.join("."), reference };
      if (reference !== null) out.mapped.push(entry);
      else if (EXTERNAL_IDS.has(`${type}.${entry.path}`)) out.external.push(entry);
      else out.unmapped.push(entry);
    }
  };
  for (const type of Object.keys(schema.resource_schemas)) {
    walk(type, "resource", schemaAttributes(schema, type, "resource"), []);
  }
  for (const type of Object.keys(schema.data_source_schemas)) {
    walk(type, "data", schemaAttributes(schema, type, "data"), []);
  }
  return out;
}

function kindOf(a: SchemaAttribute): { kind: AttributeKind; element: ValueKind | null } {
  if (a.nested) {
    const mode = a.nested.mode;
    if (mode === "single") return { kind: "object", element: null };
    if (mode === "list" || mode === "set") return { kind: "objects", element: null };
    return { kind: "unsupported", element: null };
  }
  const t = a.type;
  if (t === "string" || t === "number" || t === "bool") return { kind: t, element: null };
  if (Array.isArray(t) && (t[0] === "list" || t[0] === "set" || t[0] === "map")) {
    const e = t[1];
    if (e === "string" || e === "number" || e === "bool") return { kind: t[0], element: e };
  }
  return { kind: "unsupported", element: null };
}

/** Reads the exactly-one-of rule of a write-only companion from its description. */
function exactlyOne(companion: SchemaAttribute | undefined): boolean {
  return companion?.description.includes("Set exactly one of") ?? false;
}

interface Walk {
  schema: ProviderSchema;
  type: string;
  mode: ResourceMode;
  common: ReadonlySet<string>;
  managed: ReadonlySet<string>;
}

function describeAttributes(
  w: Walk,
  attributes: SchemaAttributes | undefined,
  prefix: string[],
): AttributeDescription[] {
  const all = attributes ?? {};
  const out = Object.entries(all).map(([name, a]): AttributeDescription => {
    const path = [...prefix, name];
    const { kind, element } = kindOf(a);
    const wo = all[`${name}_wo`];
    const base = name.endsWith("_wo_version")
      ? name.slice(0, -"_wo_version".length)
      : name.endsWith("_wo")
        ? name.slice(0, -"_wo".length)
        : null;
    const companionOf = base !== null && all[base]?.sensitive ? base : null;
    const hasWo = wo?.writeOnly === true;
    const ownWo = a.writeOnly && companionOf === null;
    const secret: SecretMode | null =
      hasWo || ownWo ? "write-only" : a.sensitive ? "sensitive" : null;
    const required = a.required || (hasWo && exactlyOne(wo));
    const settable = (a.required || a.optional) && companionOf === null;
    const dotted = path.join(".");
    const group = required
      ? "required"
      : w.common.has(prefix.length === 0 ? name : dotted)
        ? "common"
        : "other";
    return {
      name,
      path,
      kind,
      element,
      required,
      optional: a.optional,
      computed: a.computed,
      settable,
      sensitive: a.sensitive,
      deprecated: a.deprecated,
      secret,
      writeOnly: hasWo
        ? {
            attribute: `${name}_wo`,
            version: `${name}_wo_version` in all ? `${name}_wo_version` : null,
          }
        : ownWo
          ? { attribute: name, version: `${name}_version` in all ? `${name}_version` : null }
          : null,
      companionOf,
      description: a.description,
      enum: ENUMS[`${w.type}.${dotted}`] ?? null,
      reference:
        kind === "objects" || kind === "object" ? null : foreignKey(w.schema, w.type, w.mode, path),
      group,
      managed: prefix.length === 0 && w.managed.has(name),
      minItems: a.nested?.minItems ?? null,
      maxItems: a.nested?.maxItems ?? null,
      attributes: a.nested ? describeAttributes(w, a.nested.attributes, path) : [],
    };
  });
  return sortAttributes(out);
}

const GROUP_ORDER = { required: 0, common: 1, other: 2 };

/** Sorts in form order: settable before hidden, then `name`, then by group, then by name. */
function sortAttributes(list: AttributeDescription[]): AttributeDescription[] {
  return list.toSorted((a, b) => {
    if (a.settable !== b.settable) return a.settable ? -1 : 1;
    if ((a.name === "name") !== (b.name === "name")) return a.name === "name" ? -1 : 1;
    const g = GROUP_ORDER[a.group] - GROUP_ORDER[b.group];
    return g !== 0 ? g : a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
}

export interface DescribeOptions {
  /** The attribute paths of the `common` group. The default is the paths that the example of the type sets. */
  common?: Iterable<string>;
  /** Marks the attributes that a preset object of this kind controls. */
  preset?: PresetObjectKind;
}

/** Describes a resource type or a data source type for a form. Undefined when the schema does not know it. */
export function describeResource(
  schema: ProviderSchema,
  type: string,
  mode: ResourceMode = "resource",
  options: DescribeOptions = {},
): ResourceDescription | undefined {
  const record = mode === "data" ? schema.data_source_schemas : schema.resource_schemas;
  const block = record[type]?.block;
  const blockAttributes = schemaAttributes(schema, type, mode);
  if (block === undefined || blockAttributes === undefined) return undefined;
  const attributes = describeAttributes(
    {
      schema,
      type,
      mode,
      common: new Set(options.common ?? (mode === "resource" ? exampleAttributePaths(type) : [])),
      managed: new Set(options.preset === undefined ? [] : PRESET_MANAGED[options.preset]),
    },
    blockAttributes,
    [],
  );
  const settable = new Set(attributes.filter((a) => a.settable).map((a) => a.name));
  const description = block.description ?? "";
  return {
    type,
    mode,
    title: title(type),
    category: category(type),
    summary: summary(description),
    description,
    deprecated: block.deprecated ?? false,
    attributes,
    rules: rulesFor(type, mode, settable),
  };
}

/** Lists the resource types (or the data source types) for a picker, by category and then by title. */
export function resourceTypes(
  schema: ProviderSchema,
  mode: ResourceMode = "resource",
): ResourceTypeInfo[] {
  const record = mode === "data" ? schema.data_source_schemas : schema.resource_schemas;
  return Object.entries(record)
    .map(([type, s]) => ({
      type,
      mode,
      title: title(type),
      category: category(type),
      summary: summary(s.block.description ?? ""),
    }))
    .toSorted(
      (a, b) =>
        CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
        a.title.localeCompare(b.title),
    );
}

/** Finds the description of an attribute by its path. */
export function findAttribute(
  attributes: readonly AttributeDescription[],
  path: readonly string[],
): AttributeDescription | undefined {
  const [head, ...rest] = path;
  const found = attributes.find((a) => a.name === head);
  if (found === undefined || rest.length === 0) return found;
  return findAttribute(found.attributes, rest);
}

/** The resource type of each preset target kind. A database or a notification depends on the config. */
export const PRESET_TARGET_TYPES: Readonly<Record<PresetTargetKind, readonly string[]>> = {
  project: ["dokploy_project"],
  environment: ["dokploy_environment"],
  application: ["dokploy_application"],
  compose: ["dokploy_compose"],
  database: DATABASE_TYPES,
  destination: ["dokploy_destination"],
  notification: [
    "dokploy_discord_notification",
    "dokploy_slack_notification",
    "dokploy_email_notification",
  ],
  github: ["data.dokploy_github_provider"],
  gitlab: ["dokploy_gitlab_provider"],
};
