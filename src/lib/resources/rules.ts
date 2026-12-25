import type { ResourceMode } from "./model";

/** A condition on one attribute. Without `equals`, the attribute only has to be set. */
export interface Condition {
  attribute: string;
  equals?: readonly string[];
}

/**
 * A rule of the provider that the schema does not show. Each attribute is a dot path from the block,
 * for example `swarm.mode`. A secret counts as set when its logical attribute is set.
 */
export type ValidatorRule =
  | { kind: "exactlyOneOf"; attributes: readonly string[]; message: string }
  | { kind: "atMostOneOf"; attributes: readonly string[]; message: string }
  | { kind: "requiredTogether"; attributes: readonly string[]; message: string }
  | { kind: "requiredWhen"; attribute: string; when: Condition; message: string }
  | { kind: "forbiddenWhen"; attributes: readonly string[]; when: Condition; message: string }
  | { kind: "forbiddenUnless"; attributes: readonly string[]; when: Condition; message: string }
  /** A rule that the generator cannot check. The UI can show the message as a hint. */
  | { kind: "note"; attributes: readonly string[]; message: string };

const oneOf = (attributes: readonly string[], message: string): ValidatorRule => ({
  kind: "exactlyOneOf",
  attributes,
  message,
});
const atMostOne = (attributes: readonly string[], message: string): ValidatorRule => ({
  kind: "atMostOneOf",
  attributes,
  message,
});

const GIT_SOURCES = ["github", "gitlab", "bitbucket", "gitea", "azure_devops", "git"];
const APPLICATION_SOURCES = [...GIT_SOURCES, "docker"];
const COMPOSE_SOURCES = [...GIT_SOURCES, "raw"];
const REPLICAS = atMostOne(
  ["replicas", "swarm.mode"],
  "Set replicas or swarm.mode, not both. Dokploy uses swarm.mode when both are set.",
);
const DATABASES = ["dokploy_postgres", "dokploy_mysql", "dokploy_mariadb", "dokploy_mongo"];

/** The rules of each resource type. A type without an entry has no rule. */
export const RESOURCE_RULES: Readonly<Record<string, readonly ValidatorRule[]>> = {
  dokploy_application: [
    oneOf(APPLICATION_SOURCES, `Set exactly one source: ${APPLICATION_SOURCES.join(", ")}.`),
    REPLICAS,
  ],
  dokploy_compose: [
    oneOf(COMPOSE_SOURCES, `Set exactly one source: ${COMPOSE_SOURCES.join(", ")}.`),
  ],
  ...Object.fromEntries([...DATABASES, "dokploy_redis"].map((type) => [type, [REPLICAS]])),
  dokploy_libsql: [
    REPLICAS,
    {
      kind: "forbiddenWhen",
      attributes: ["swarm.ulimits"],
      when: { attribute: "swarm" },
      message: "A libsql service cannot set swarm.ulimits.",
    },
    {
      kind: "requiredWhen",
      attribute: "sqld_primary_url",
      when: { attribute: "sqld_node", equals: ["replica"] },
      message: "A replica (sqld_node = replica) needs sqld_primary_url.",
    },
    {
      kind: "forbiddenUnless",
      attributes: ["sqld_primary_url"],
      when: { attribute: "sqld_node", equals: ["replica"] },
      message: "Set sqld_primary_url only for a replica (sqld_node = replica).",
    },
    {
      kind: "forbiddenWhen",
      attributes: ["external_port", "external_admin_port", "external_grpc_port"],
      when: { attribute: "sqld_node", equals: ["replica"] },
      message: "A replica cannot have an external port.",
    },
  ],
  dokploy_domain: [
    oneOf(["application_id", "compose_id"], "Set exactly one of application_id and compose_id."),
  ],
  dokploy_preview_deployment: [oneOf(["branch", "tag"], "Set exactly one of branch and tag.")],
  dokploy_api_key: [
    {
      kind: "forbiddenWhen",
      attributes: ["access.capabilities"],
      when: { attribute: "access.type", equals: ["readOnly"] },
      message: "A read-only key (access.type = readOnly) cannot set access.capabilities.",
    },
  ],
  dokploy_destination: [
    {
      kind: "requiredTogether",
      attributes: ["access_key", "secret_access_key"],
      message:
        "Set access_key and secret_access_key together. Set neither to use the IAM role or the environment credentials of the machine that runs the backup.",
    },
  ],
  dokploy_environment_variables: [
    oneOf(
      ["application_id", "compose_id", "environment_id"],
      "Set exactly one of application_id, compose_id, and environment_id.",
    ),
    {
      kind: "note",
      attributes: ["variables"],
      message:
        "A value cannot contain a line break, and a name cannot contain =, a space, or a line break. The target must not manage env itself.",
    },
  ],
  dokploy_patch: [
    oneOf(["application_id", "compose_id"], "Set exactly one of application_id and compose_id."),
  ],
  dokploy_mount: [
    atMostOne(["host_path", "volume_name"], "Set host_path or volume_name, not both."),
    atMostOne(["host_path", "content"], "Set host_path or content, not both."),
    atMostOne(["volume_name", "content"], "Set volume_name or content, not both."),
    {
      kind: "requiredTogether",
      attributes: ["content", "file_path"],
      message: "Set content and file_path together.",
    },
  ],
  dokploy_vault_provider: [
    oneOf(
      [
        "hashicorp",
        "infisical",
        "aws",
        "doppler",
        "azure",
        "scaleway",
        "phase",
        "aws_parameter_store",
      ],
      "Set exactly one vault block.",
    ),
  ],
  dokploy_bitbucket_provider: [
    oneOf(
      ["username", "email"],
      "Set username with an app password, or email with an API token, not both.",
    ),
    {
      kind: "requiredWhen",
      attribute: "app_password",
      when: { attribute: "username" },
      message: "username needs app_password.",
    },
    {
      kind: "requiredWhen",
      attribute: "api_token",
      when: { attribute: "email" },
      message: "email needs api_token.",
    },
  ],
  dokploy_backup: [
    {
      kind: "requiredWhen",
      attribute: "compose_database_type",
      when: { attribute: "service_type", equals: ["compose"] },
      message: "A backup of a compose service needs compose_database_type.",
    },
    {
      kind: "forbiddenUnless",
      attributes: ["compose_database_type"],
      when: { attribute: "service_type", equals: ["compose"] },
      message: "Set compose_database_type only when service_type is compose.",
    },
    {
      kind: "note",
      attributes: [
        "compose_database_user",
        "compose_database_password",
        "compose_database_root_password",
      ],
      message:
        "A compose backup needs the credentials of the dump: the user for postgres, the user and the password for mariadb and mongo, the root password for mysql.",
    },
  ],
  dokploy_schedule: [
    {
      kind: "requiredWhen",
      attribute: "service_id",
      when: { attribute: "schedule_type", equals: ["application", "compose", "server"] },
      message: "Each schedule_type but dokploy-server needs service_id.",
    },
  ],
};

const ID_OR_NAME = oneOf(["id", "name"], "Set exactly one of id and name.");
const SERVICE_LOOKUP: readonly ValidatorRule[] = [
  ID_OR_NAME,
  {
    kind: "requiredTogether",
    attributes: ["environment_id", "name"],
    message: "Set environment_id together with name.",
  },
];

function childLookup(parent: string, with_: string[], by: string[]): ValidatorRule[] {
  return [
    oneOf(["id", parent], `Set exactly one of id and ${parent}.`),
    {
      kind: "requiredTogether",
      attributes: [parent, ...with_],
      message: `Set ${[parent, ...with_].join(" and ")} together.`,
    },
    ...by.map((b) => atMostOne(["id", b], `Set id or ${b}, not both.`)),
  ];
}

/** The rules of each data source type. A data source with `id` and `name` and no entry uses `ID_OR_NAME`. */
export const DATA_SOURCE_RULES: Readonly<Record<string, readonly ValidatorRule[]>> = {
  dokploy_application: SERVICE_LOOKUP,
  dokploy_compose: SERVICE_LOOKUP,
  dokploy_libsql: SERVICE_LOOKUP,
  ...Object.fromEntries([...DATABASES, "dokploy_redis"].map((type) => [type, SERVICE_LOOKUP])),
  dokploy_environment: [
    ID_OR_NAME,
    {
      kind: "requiredTogether",
      attributes: ["project_id", "name"],
      message: "Set project_id together with name.",
    },
  ],
  dokploy_user: [oneOf(["id", "email"], "Set exactly one of id and email.")],
  dokploy_domain: [oneOf(["id", "host"], "Set exactly one of id and host.")],
  dokploy_patch: [
    oneOf(
      ["id", "application_id", "compose_id"],
      "Set exactly one of id, application_id, and compose_id.",
    ),
    oneOf(["id", "file_path"], "Set exactly one of id and file_path."),
  ],
  dokploy_volume_backup: childLookup("service_id", ["service_type"], ["name"]),
  dokploy_mount: childLookup("service_id", ["service_type"], ["mount_path", "host_path"]),
  dokploy_redirect: childLookup("application_id", ["regex"], ["regex"]),
  dokploy_port: childLookup("application_id", ["published_port"], ["published_port"]),
  dokploy_security: childLookup("application_id", ["username"], ["username"]),
  dokploy_backup: childLookup("service_id", ["service_type"], ["prefix"]),
  dokploy_schedule: childLookup("service_id", ["schedule_type"], ["name"]),
};

/** Returns the rules of a type. `settable` names the attributes that a config can set. */
export function rulesFor(
  type: string,
  mode: ResourceMode,
  settable: ReadonlySet<string>,
): readonly ValidatorRule[] {
  if (mode === "resource") return RESOURCE_RULES[type] ?? [];
  const rules = DATA_SOURCE_RULES[type];
  if (rules !== undefined) return rules;
  return settable.has("id") && settable.has("name") ? [ID_OR_NAME] : [];
}

const swarm = (prefix: string): [string, readonly string[]][] => [
  [`${prefix}swarm.update_config.failure_action`, ["continue", "pause", "rollback"]],
  [`${prefix}swarm.update_config.order`, ["start-first", "stop-first"]],
  [`${prefix}swarm.rollback_config.failure_action`, ["continue", "pause", "rollback"]],
  [`${prefix}swarm.rollback_config.order`, ["start-first", "stop-first"]],
  [`${prefix}swarm.restart_policy.condition`, ["none", "on-failure", "any"]],
  [`${prefix}swarm.endpoint_spec.mode`, ["vip", "dnsrr"]],
  [`${prefix}swarm.endpoint_spec.ports.protocol`, ["tcp", "udp", "sctp"]],
  [`${prefix}swarm.endpoint_spec.ports.publish_mode`, ["ingress", "host"]],
];

const SERVICE_TYPES = [
  "application",
  "postgres",
  "mysql",
  "mariadb",
  "mongo",
  "redis",
  "compose",
  "libsql",
];
const CERTIFICATE_TYPES = ["letsencrypt", "none", "custom"];

/**
 * The allowed values of each string attribute that the provider checks with a fixed list, keyed by
 * `type.path`. They come from the validators of the provider source; the schema does not show them.
 */
export const ENUMS: Readonly<Record<string, readonly string[]>> = Object.fromEntries([
  ...[
    "dokploy_application",
    "dokploy_postgres",
    "dokploy_mysql",
    "dokploy_mariadb",
    "dokploy_mongo",
    "dokploy_redis",
    "dokploy_libsql",
  ].flatMap((type) => swarm(`${type}.`)),
  [
    "dokploy_application.build.type",
    ["nixpacks", "dockerfile", "railpack", "heroku_buildpacks", "paketo_buildpacks", "static"],
  ],
  ["dokploy_application.github.trigger_type", ["push", "tag"]],
  ["dokploy_application.preview_deployments.certificate_type", CERTIFICATE_TYPES],
  ["dokploy_compose.compose_type", ["docker-compose", "stack"]],
  ["dokploy_compose.trigger_type", ["push", "tag"]],
  ["dokploy_patch.type", ["create", "update", "delete"]],
  ["dokploy_backup.service_type", ["postgres", "mysql", "mariadb", "mongo", "libsql", "compose"]],
  ["dokploy_backup.compose_database_type", ["postgres", "mysql", "mariadb", "mongo", "libsql"]],
  ["dokploy_libsql.sqld_node", ["primary", "replica"]],
  [
    "dokploy_telemetry_provider.provider_type",
    [
      "loki",
      "datadog",
      "betterstack",
      "elasticsearch",
      "splunk_hec",
      "aws_cloudwatch",
      "prometheus_remote_write",
      "new_relic",
      "influxdb",
    ],
  ],
  ["dokploy_telemetry_provider.signals", ["logs", "metrics"]],
  ["dokploy_server.server_type", ["deploy", "build"]],
  ["dokploy_web_server_settings.certificate_type", ["letsencrypt", "custom", "none"]],
  ["dokploy_volume_backup.service_type", SERVICE_TYPES],
  ["dokploy_mount.service_type", SERVICE_TYPES],
  ["dokploy_mount.type", ["bind", "volume", "file"]],
  ["dokploy_registry.registry_type", ["cloud"]],
  ["dokploy_schedule.schedule_type", ["application", "compose", "server", "dokploy-server"]],
  ["dokploy_schedule.shell_type", ["bash", "sh"]],
  ["dokploy_port.protocol", ["tcp", "udp"]],
  ["dokploy_port.publish_mode", ["host", "ingress"]],
  ["dokploy_network.driver", ["bridge", "overlay"]],
  ["dokploy_domain.certificate_type", CERTIFICATE_TYPES],
  ["dokploy_api_key.access.type", ["readOnly", "custom"]],
  ["dokploy_organization_sign_in_requirement.requirement", ["none", "two_factor", "passkey"]],
]);

/** The value of one attribute for a rule check: set, a known string, or not set. */
export type Presence = { set: false } | { set: true; text?: string };

function holds(when: Condition, get: (path: string) => Presence): boolean {
  const p = get(when.attribute);
  if (!p.set) return false;
  if (when.equals === undefined) return true;
  return p.text !== undefined && when.equals.includes(p.text);
}

/** Returns the message of each rule that the attributes break. A rule of kind `note` never breaks. */
export function brokenRules(
  rules: readonly ValidatorRule[],
  get: (path: string) => Presence,
): ValidatorRule[] {
  const isSet = (path: string) => get(path).set;
  /** A condition on a value that only the apply knows, for example a reference, cannot break a rule. */
  const unknown = (when: Condition) => {
    const p = get(when.attribute);
    return when.equals !== undefined && p.set && p.text === undefined;
  };
  return rules.filter((rule) => {
    if ("when" in rule && unknown(rule.when)) return false;
    switch (rule.kind) {
      case "exactlyOneOf":
        return rule.attributes.filter(isSet).length !== 1;
      case "atMostOneOf":
        return rule.attributes.filter(isSet).length > 1;
      case "requiredTogether": {
        const n = rule.attributes.filter(isSet).length;
        return n > 0 && n < rule.attributes.length;
      }
      case "requiredWhen":
        return holds(rule.when, get) && !isSet(rule.attribute);
      case "forbiddenWhen":
        return holds(rule.when, get) && rule.attributes.some(isSet);
      case "forbiddenUnless":
        return !holds(rule.when, get) && rule.attributes.some(isSet);
      case "note":
        return false;
    }
  });
}
