import { Application, Compose, type Config, DEFAULT_CONFIG } from "@/lib/config";
import { PRESETS } from "@/lib/presets";

import type { AttrValue, Attributes, ExtraResource, RefTarget } from "./model";
import { value as v } from "./model";

/**
 * Example resources, one for each resource type of the provider. They follow the examples of the
 * provider (`examples/resources/<type>/resource.tf`). The key of each example is its type without
 * the `dokploy_` prefix, and the examples reference each other by these keys. The UI can use them as
 * starting points, and the checks prove that each one gives valid Terraform.
 */

const PRODUCTION: RefTarget = { kind: "environment", environment: "production" };
const DEV: RefTarget = { kind: "environment", environment: "dev" };
const PROJECT: RefTarget = { kind: "project" };
const APP: RefTarget = { kind: "application", index: 0 };
const COMPOSE: RefTarget = { kind: "compose", index: 0 };

const env = v.ref(PRODUCTION);
const secret = v.secret();
const s = v.string;
const n = v.number;
const b = v.bool;

const SWARM_UPDATE = v.object({ parallelism: n(1), order: s("stop-first") });

function resource(
  type: string,
  name: string,
  attributes: Attributes,
  mode: "resource" | "data" = "resource",
): ExtraResource {
  const key = type.replace(/^dokploy_/, "");
  return {
    key: mode === "data" ? `${key}_lookup` : key,
    type,
    ...(mode === "data" ? { mode } : {}),
    name,
    attributes,
  };
}

const notification = (type: string, name: string, attributes: Attributes) =>
  resource(`dokploy_${type}_notification`, name, attributes);

/** The data sources that the examples look up. */
export const DATA_SOURCE_EXAMPLES: readonly ExtraResource[] = [
  resource("dokploy_github_provider", "github", { name: s("my-github-app") }, "data"),
];

/** One example for each resource type, in the order of the provider schema. */
export const RESOURCE_EXAMPLES: readonly ExtraResource[] = [
  resource("dokploy_ai", "openai", {
    name: s("openai"),
    api_url: s("https://api.openai.com/v1"),
    model: s("gpt-4o-mini"),
    api_key: secret,
  }),
  resource("dokploy_api_key", "ci", {
    name: s("github-actions"),
    prefix: s("ci"),
    expires_in: n(2592000),
    rate_limit_enabled: b(true),
    rate_limit_max: n(600),
    rate_limit_time_window: n(60000),
    access: v.object({
      type: s("custom"),
      capabilities: v.object({ can_create_services: b(true), can_delete_services: b(true) }),
      resources: v.object({
        accessed_projects: v.list(v.ref(PROJECT)),
        accessed_environments: v.list(v.ref(PRODUCTION)),
      }),
    }),
  }),
  resource("dokploy_application", "web", {
    name: s("web"),
    environment_id: env,
    github: v.object({
      owner: s("my-org"),
      repository: s("web"),
      branch: s("main"),
      github_id: v.resource("github_provider_lookup"),
    }),
    build: v.object({ type: s("nixpacks") }),
    preview_deployments: v.object({
      enabled: b(true),
      limit: n(3),
      port: n(4321),
      https: b(true),
      wildcard: s("*.preview.example.com"),
      certificate_type: s("letsencrypt"),
      build_secrets: secret,
    }),
    rollback: v.object({ enabled: b(true), registry_id: v.resource("registry") }),
    network_ids: v.list(v.resource("network")),
    memory_limit: s("1073741824"),
    swarm: v.object({
      health_check: v.object({
        test: v.strings("CMD", "curl", "-f", "http://localhost:3000/health"),
        interval: n(30000000000),
        retries: n(3),
      }),
      placement: v.object({ constraints: v.strings("node.role == manager") }),
      update_config: v.object({ parallelism: n(1), order: s("start-first") }),
    }),
  }),
  resource("dokploy_azure_devops_provider", "acme", {
    name: s("acme"),
    organization_url: s("https://dev.azure.com/acme"),
    personal_access_token: secret,
  }),
  resource("dokploy_backup", "db_nightly", {
    service_id: v.resource("postgres"),
    service_type: s("postgres"),
    database: s("app"),
    prefix: s("backups/app/"),
    cron_expression: s("0 3 * * *"),
    destination_id: v.resource("destination"),
    keep_latest_count: n(30),
    custom_name: s("app"),
  }),
  resource("dokploy_bitbucket_provider", "acme", {
    name: s("acme"),
    email: s("deploy-bot@example.com"),
    workspace_name: s("acme"),
    api_token: secret,
  }),
  resource("dokploy_certificate", "wildcard", {
    name: s("wildcard-example-com"),
    certificate_data: s(
      "-----BEGIN CERTIFICATE-----\nMIIBszCCAVmgAwIBAgIUExampleOnly\n-----END CERTIFICATE-----\n",
    ),
    private_key: secret,
    server_id: v.resource("server"),
  }),
  resource("dokploy_compose", "web-stack", {
    name: s("web-stack"),
    environment_id: env,
    description: s("Defined entirely in Terraform"),
    raw: v.object({
      compose_file: s(
        'services:\n  web:\n    image: nginx:alpine\n    ports:\n      - "8080:80"\n',
      ),
    }),
    pull_images: b(true),
    service_networks: v.objects({
      service_name: s("web"),
      network_ids: v.list(v.resource("network")),
    }),
  }),
  notification("custom", "pipeline", {
    name: s("pipeline"),
    endpoint: s("https://hooks.example.com/dokploy"),
    headers: v.map({ Authorization: secret, "X-Source": "dokploy" }),
    app_deploy: b(true),
    app_build_error: b(true),
    database_backup: b(true),
  }),
  resource("dokploy_destination", "backups", {
    name: s("app-backups"),
    provider_name: s("Cloudflare"),
    endpoint: s("https://account-id.r2.cloudflarestorage.com"),
    bucket: s("app-backups"),
    region: s("auto"),
    access_key: secret,
    secret_access_key: secret,
    additional_flags: v.strings("--s3-no-check-bucket"),
  }),
  notification("discord", "backups", {
    name: s("backups"),
    webhook_url: secret,
    decoration: b(false),
    database_backup: b(true),
    volume_backup: b(true),
  }),
  resource("dokploy_domain", "www", {
    application_id: v.ref(APP),
    host: s("www.example.com"),
    port: n(3000),
    https: b(true),
    certificate_type: s("letsencrypt"),
    path: s("/"),
  }),
  notification("email", "ops", {
    name: s("ops-mail"),
    smtp_server: s("smtp.example.com"),
    smtp_port: n(587),
    username: s("dokploy@example.com"),
    from_address: s("dokploy@example.com"),
    to_addresses: v.strings("ops@example.com", "dev@example.com"),
    password: secret,
    app_deploy: b(true),
    app_build_error: b(true),
  }),
  resource("dokploy_environment", "staging", {
    project_id: v.ref(PROJECT),
    name: s("staging"),
    description: s("Pre-production environment"),
    env: s("LOG_LEVEL=debug\nFEATURE_FLAGS=beta\n"),
  }),
  resource("dokploy_environment_variables", "staging", {
    environment_id: v.resource("environment"),
    variables: v.map({ REGION: "eu-west-1", FEATURE_FLAGS: "beta", API_TOKEN: secret }),
  }),
  resource("dokploy_gitea_provider", "gitea", {
    name: s("gitea"),
    gitea_url: s("https://gitea.example.com"),
    client_id: v.variable("The client ID of the Gitea OAuth2 application."),
    client_secret: secret,
  }),
  resource("dokploy_gitlab_provider", "my-group", {
    name: s("my-group"),
    application_id: v.variable("The application ID of the GitLab OAuth application."),
    group_name: s("my-group"),
    secret,
  }),
  notification("gotify", "phone", {
    name: s("phone"),
    server_url: s("https://gotify.example.com"),
    priority: n(8),
    app_token: secret,
    app_build_error: b(true),
    server_threshold: b(true),
  }),
  notification("lark", "deploys", {
    name: s("deploys"),
    webhook_url: secret,
    app_deploy: b(true),
    app_build_error: b(true),
  }),
  resource("dokploy_libsql", "edge-db", {
    name: s("edge-db"),
    environment_id: env,
    database_user: s("libsql"),
    database_password: secret,
    docker_image: s("ghcr.io/tursodatabase/libsql-server:v0.24.32"),
    external_port: n(8080),
    external_admin_port: n(8081),
    external_grpc_port: n(8082),
    swarm: v.object({ placement: v.object({ constraints: v.strings("node.labels.tier == db") }) }),
  }),
  resource("dokploy_mariadb", "mariadb-db", {
    name: s("mariadb-db"),
    environment_id: v.ref(DEV),
    database_name: s("app"),
    database_user: s("app"),
    database_password: secret,
    database_root_password: secret,
    docker_image: s("mariadb:11.4"),
    env: s("TZ=UTC\n"),
  }),
  notification("mattermost", "deploys", {
    name: s("deploys"),
    channel: s("deploys"),
    username: s("dokploy"),
    webhook_url: secret,
    app_deploy: b(true),
  }),
  resource("dokploy_mongo", "mongo-db", {
    name: s("mongo-db"),
    environment_id: env,
    database_user: s("app"),
    database_password: secret,
    docker_image: s("mongo:7"),
    swarm: v.object({ mode: v.object({ replicated: v.object({ replicas: n(1) }) }) }),
  }),
  resource("dokploy_mount", "uploads", {
    service_id: v.ref(APP),
    service_type: s("application"),
    type: s("volume"),
    volume_name: s("web-uploads"),
    mount_path: s("/app/uploads"),
  }),
  resource("dokploy_mysql", "mysql-db", {
    name: s("mysql-db"),
    environment_id: env,
    database_name: s("app"),
    database_user: s("app"),
    database_password: secret,
    database_root_password: secret,
    docker_image: s("mysql:8"),
    args: v.strings("--character-set-server=utf8mb4"),
  }),
  resource("dokploy_network", "backend", {
    name: s("backend-net"),
    driver: s("overlay"),
    attachable: b(true),
    ipam: v.object({ config: v.objects({ subnet: s("172.28.0.0/16") }) }),
  }),
  notification("ntfy", "phone", {
    name: s("phone"),
    server_url: s("https://ntfy.sh"),
    topic: s("my-org-dokploy"),
    priority: n(4),
    access_token: secret,
    app_deploy: b(true),
    app_build_error: b(true),
  }),
  resource("dokploy_organization", "main", {
    name: s("Acme"),
    logo: s("https://acme.example.com/logo.png"),
    default_role: s("member"),
  }),
  resource("dokploy_organization_sign_in_requirement", "this", {
    requirement: s("two_factor"),
  }),
  resource("dokploy_patch", "no_override", {
    compose_id: v.ref(COMPOSE),
    file_path: s("docker-compose.override.yml"),
    type: s("delete"),
  }),
  resource("dokploy_port", "metrics", {
    application_id: v.ref(APP),
    published_port: n(9100),
    target_port: n(9100),
    protocol: s("tcp"),
    publish_mode: s("host"),
  }),
  resource("dokploy_postgres", "app-db", {
    name: s("app-db"),
    environment_id: env,
    database_name: s("app"),
    database_user: s("app"),
    database_password: secret,
    docker_image: s("postgres:16-alpine"),
    env: s("TZ=UTC\n"),
    memory_limit: s("1073741824"),
    memory_reservation: s("536870912"),
    swarm: v.object({
      update_config: SWARM_UPDATE,
      restart_policy: v.object({ condition: s("on-failure"), max_attempts: n(3) }),
    }),
  }),
  resource("dokploy_preview_deployment", "candidate", {
    application_id: v.ref(APP),
    tag: s("pr-42"),
  }),
  resource("dokploy_project", "site", {
    name: s("site"),
    description: s("Marketing site"),
    env: s("REGION=eu-west-1\n"),
    tag_ids: v.list(v.resource("tag")),
  }),
  notification("pushover", "oncall", {
    name: s("on-call"),
    priority: n(2),
    retry: n(60),
    expire: n(3600),
    user_key: secret,
    api_token: secret,
    app_build_error: b(true),
    server_threshold: b(true),
  }),
  resource("dokploy_redirect", "legacy_blog", {
    application_id: v.ref(APP),
    regex: s("^/blog/(.*)"),
    replacement: s("/posts/$1"),
    permanent: b(true),
  }),
  resource("dokploy_redis", "cache", {
    name: s("cache"),
    environment_id: env,
    database_password: secret,
    docker_image: s("redis:8"),
    env: s("TZ=UTC\n"),
  }),
  resource("dokploy_registry", "ghcr", {
    name: s("ghcr"),
    url: s("ghcr.io"),
    username: s("my-org-bot"),
    password: secret,
    image_prefix: s("my-org"),
  }),
  notification("resend", "ops", {
    name: s("ops-resend"),
    from_address: s("dokploy@example.com"),
    to_addresses: v.strings("ops@example.com"),
    api_key: secret,
    app_build_error: b(true),
    database_backup: b(true),
  }),
  resource("dokploy_schedule", "prune", {
    name: s("nightly-prune"),
    schedule_type: s("application"),
    service_id: v.ref(APP),
    cron_expression: s("0 3 * * *"),
    command: s("node scripts/prune.js"),
    timezone: s("Africa/Johannesburg"),
  }),
  resource("dokploy_security", "staging_gate", {
    application_id: v.ref(APP),
    username: s("preview"),
    password: secret,
  }),
  resource("dokploy_server", "worker", {
    name: s("worker-1"),
    ip_address: s("203.0.113.10"),
    ssh_key_id: v.resource("ssh_key"),
  }),
  notification("slack", "deploys", {
    name: s("deploys"),
    channel: s("#deploys"),
    webhook_url: secret,
    app_deploy: b(true),
    app_build_error: b(true),
  }),
  resource("dokploy_ssh_key", "deploy", {
    name: s("deploy"),
    description: s("Key that Dokploy uses to reach the worker servers"),
    public_key: s("ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExampleOnly deploy@example.com"),
    private_key: secret,
  }),
  resource("dokploy_tag", "production", { name: s("production"), color: s("#0a8a74") }),
  notification("teams", "deploys", {
    name: s("deploys"),
    webhook_url: secret,
    app_deploy: b(true),
    app_build_error: b(true),
  }),
  notification("telegram", "alerts", {
    name: s("alerts"),
    chat_id: s("-1001234567890"),
    message_thread_id: s("42"),
    bot_token: secret,
    server_threshold: b(true),
    dokploy_restart: b(true),
  }),
  resource("dokploy_telemetry_provider", "loki", {
    name: s("loki"),
    provider_type: s("loki"),
    signals: v.strings("logs"),
    endpoint: s("https://logs.example.com/loki/api/v1/push"),
    api_key: secret,
    extra_config: v.map({ tenantId: "dokploy" }),
  }),
  resource("dokploy_user", "dev", {
    email: s("dev@example.com"),
    role: s("member"),
    password: secret,
  }),
  resource("dokploy_user_permissions", "dev", {
    user_id: v.resource("user"),
    accessed_projects: v.list(v.ref(PROJECT)),
    accessed_environments: v.list(v.ref(DEV)),
    can_create_services: b(true),
    can_access_docker: b(true),
  }),
  resource("dokploy_vault_provider", "secrets", {
    name: s("prod-vault"),
    hashicorp: v.object({ url: s("https://vault.example.com:8200"), token: secret }),
    assignments: v.objects({
      project_id: v.ref(PROJECT),
      environment_ids: v.list(v.ref(PRODUCTION)),
    }),
  }),
  resource("dokploy_volume_backup", "uploads", {
    name: s("web-uploads-nightly"),
    service_id: v.ref(APP),
    service_type: s("application"),
    volume_name: v.resource("mount", "volume_name"),
    prefix: s("volumes/web/"),
    cron_expression: s("0 4 * * *"),
    destination_id: v.resource("destination"),
    keep_latest_count: n(14),
  }),
  resource("dokploy_web_server_backup", "nightly", {
    destination_id: v.resource("destination"),
    cron_expression: s("0 3 * * *"),
    prefix: s("dokploy/"),
    keep_latest_count: n(14),
  }),
  resource("dokploy_web_server_settings", "this", {
    host: s("dokploy.example.com"),
    https: b(true),
    certificate_type: s("letsencrypt"),
    lets_encrypt_email: s("ops@example.com"),
    builds_concurrency: n(2),
    log_cleanup_cron: s("0 3 * * *"),
    telemetry_provider_ids: v.list(v.resource("telemetry_provider")),
  }),
];

/** Returns the example of a resource type. */
export function resourceExample(type: string): ExtraResource | undefined {
  return RESOURCE_EXAMPLES.find((r) => r.type === type);
}

/** Returns the attribute paths that the example of a type sets, for the `common` group of a form. */
export function exampleAttributePaths(type: string): string[] {
  const example = resourceExample(type);
  if (example === undefined) return [];
  const out: string[] = [];
  const walk = (attributes: Attributes, prefix: string) => {
    for (const [name, value] of Object.entries(attributes)) {
      const path = prefix === "" ? name : `${prefix}.${name}`;
      out.push(path);
      if (value.kind === "object") walk(value.attributes, path);
      if (value.kind === "objects") for (const item of value.items) walk(item, path);
    }
  };
  walk(example.attributes, "");
  return out;
}

function references(value: AttrValue, out: { keys: Set<string>; targets: Set<string> }) {
  switch (value.kind) {
    case "ref":
      if (value.target.kind === "resource") out.keys.add(value.target.key);
      else out.targets.add(value.target.kind);
      break;
    case "list":
      for (const item of value.items) references(item, out);
      break;
    case "map":
      for (const e of value.entries) references(e.value, out);
      break;
    case "object":
      for (const item of Object.values(value.attributes)) references(item, out);
      break;
    case "objects":
      for (const item of value.items) for (const x of Object.values(item)) references(x, out);
      break;
    default:
      break;
  }
}

const ALL = [...DATA_SOURCE_EXAMPLES, ...RESOURCE_EXAMPLES];

/** Returns the example and each example that it references through other examples, the references first. */
function withDependencies(start: ExtraResource): {
  resources: ExtraResource[];
  targets: Set<string>;
} {
  const resources: ExtraResource[] = [];
  const targets = new Set<string>();
  const visit = (r: ExtraResource) => {
    if (resources.includes(r)) return;
    const found = { keys: new Set<string>(), targets };
    for (const value of Object.values(r.attributes)) references(value, found);
    for (const key of found.keys) {
      const dep = ALL.find((x) => x.key === key);
      if (dep !== undefined) visit(dep);
    }
    resources.push(r);
  };
  visit(start);
  return { resources, targets };
}

/** The preset objects that the examples reference: one application and one compose service. */
const FIXTURE_APPLICATION: Application = Application.parse({
  name: "web",
  source: { type: "docker", image: "traefik/whoami:v1.10" },
});
const FIXTURE_COMPOSE: Compose = Compose.parse({ name: "stack" });

/** A config with the example of one type, the examples that it needs, and the preset objects that it references. */
export function exampleConfig(type: string): Config | undefined {
  const example = resourceExample(type);
  if (example === undefined) return undefined;
  const { resources, targets } = withDependencies(example);
  return {
    ...DEFAULT_CONFIG,
    applications: targets.has("application") ? [FIXTURE_APPLICATION] : [],
    composes: targets.has("compose") ? [FIXTURE_COMPOSE] : [],
    resources,
  };
}

/**
 * The full-stack preset with each example and extra attributes on each kind of preset object. It
 * proves unique labels and references across the preset blocks and the extra resources.
 */
export function combinedExampleConfig(): Config {
  const full = PRESETS.find((p) => p.id === "full-stack")?.config ?? DEFAULT_CONFIG;
  const [firstApp, ...apps] = full.applications;
  const [firstCompose, ...composes] = full.composes;
  return {
    ...full,
    project: {
      ...full.project,
      extra: { env: s("REGION=eu-west-1\n"), tag_ids: v.list(v.resource("tag")) },
      devExtra: { description: s("Development") },
    },
    applications: [
      ...(firstApp === undefined
        ? []
        : [
            {
              ...firstApp,
              extra: {
                memory_limit: s("536870912"),
                server_id: v.resource("server"),
                swarm: v.object({ update_config: SWARM_UPDATE }),
              },
              ...(firstApp.domain === null
                ? {}
                : { domain: { ...firstApp.domain, extra: { path: s("/app") } } }),
            },
          ]),
      ...apps,
    ],
    composes: [
      ...(firstCompose === undefined ? [] : [{ ...firstCompose, extra: { pull_images: b(true) } }]),
      ...composes,
    ],
    databases: full.databases.map((db, i) =>
      i === 0 ? Object.assign(structuredClone(db), { extra: { external_port: n(5432) } }) : db,
    ),
    backups: {
      ...full.backups,
      destinationExtra: { additional_flags: v.strings("--s3-no-check-bucket") },
      backupExtra: { enabled: b(true) },
    },
    notifications: full.notifications.map((item, i) =>
      i === 0 ? Object.assign(structuredClone(item), { extra: { decoration: b(false) } }) : item,
    ),
    resources: ALL,
  };
}
