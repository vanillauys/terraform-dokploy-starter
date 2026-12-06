import {
  Application,
  Backups,
  Compose,
  type Config,
  Database,
  type DatabaseEngine,
  DEFAULT_CONFIG,
  NotificationEvents,
} from "@/lib/config";
import { type RefTarget, value as v } from "@/lib/resources/model";

export interface Preset {
  id: string;
  title: string;
  description: string;
  config: Config;
}

const APP: Application = Application.parse({});
const COMPOSE: Compose = Compose.parse({});
const DATABASE: Database = Database.parse({});
const EVENTS: NotificationEvents = NotificationEvents.parse({});

const db = (engine: DatabaseEngine, name: string, backup: boolean): Database => ({
  ...DATABASE,
  engine,
  name,
  backup,
});

const githubApp: Application = {
  ...APP,
  name: "web",
  source: { type: "github", owner: "my-org", repository: "web", branch: "main" },
  domain: { host: "app.example.com", port: 3000, https: true },
  env: [
    { key: "NODE_ENV", value: "production" },
    { key: "DATABASE_HOST", value: "${{project.DB_HOST}}" },
  ],
};

const gitlabApp: Application = {
  ...APP,
  name: "api",
  environment: "dev",
  source: {
    type: "gitlab",
    owner: "my-group",
    repository: "api",
    branch: "main",
    projectId: 12345678,
    pathNamespace: "my-group/api",
  },
  buildType: "dockerfile",
};

const dockerApp: Application = {
  ...APP,
  name: "whoami",
  source: { type: "docker", image: "traefik/whoami:v1.10" },
  domain: { host: "whoami.example.com", port: 80, https: false },
};

const rawCompose: Compose = {
  ...COMPOSE,
  name: "web-stack",
  domain: { host: "stack.example.com", port: 80, https: true, serviceName: "web" },
};

const githubCompose: Compose = {
  ...COMPOSE,
  name: "monitoring",
  environment: "dev",
  source: { type: "github", owner: "my-org", repository: "monitoring", branch: "main" },
  composePath: "./deploy/docker-compose.yml",
};

const backups: Backups = {
  ...Backups.parse({}),
  enabled: true,
  destinationName: "r2-backups",
  providerName: "Cloudflare",
  endpoint: "https://account-id.r2.cloudflarestorage.com",
  bucket: "dokploy-backups",
  region: "auto",
};

const allDatabases: Database[] = [
  db("postgres", "postgres", true),
  db("mysql", "mysql", true),
  db("mariadb", "mariadb", true),
  db("mongo", "mongo", true),
  db("redis", "redis", false),
  db("libsql", "libsql", true),
];

const notifications: Config["notifications"] = [
  { type: "discord", name: "deploys", events: EVENTS },
  { type: "slack", name: "deploys", channel: "#deploys", events: EVENTS },
  {
    type: "email",
    name: "ops",
    smtpServer: "smtp.example.com",
    smtpPort: 587,
    username: "dokploy@example.com",
    fromAddress: "dokploy@example.com",
    toAddresses: ["ops@example.com"],
    events: { ...EVENTS, databaseBackup: true, dokployRestart: true },
  },
];

const WEB: RefTarget = { kind: "application", index: 0 };

/** A GitHub app with the service settings that the preset form does not cover. */
const appExtras: Config = {
  ...DEFAULT_CONFIG,
  project: { ...DEFAULT_CONFIG.project, name: "app-extras", dev: false },
  applications: [
    {
      ...githubApp,
      extra: { memory_limit: v.string("512m"), replicas: v.number(2) },
    },
  ],
  databases: [db("postgres", "app-db", false)],
  resources: [
    {
      key: "metrics",
      type: "dokploy_port",
      name: "metrics",
      attributes: {
        application_id: v.ref(WEB),
        published_port: v.number(9100),
        target_port: v.number(9100),
        protocol: v.string("tcp"),
      },
    },
    {
      key: "uploads",
      type: "dokploy_mount",
      name: "uploads",
      attributes: {
        service_id: v.ref(WEB),
        service_type: v.string("application"),
        type: v.string("volume"),
        volume_name: v.string("web-uploads"),
        mount_path: v.string("/app/uploads"),
      },
    },
    {
      key: "www",
      type: "dokploy_redirect",
      name: "www",
      attributes: {
        application_id: v.ref(WEB),
        regex: v.string("^https?://www\\.(.*)"),
        replacement: v.string("https://$1"),
        permanent: v.bool(true),
      },
    },
    {
      key: "prune",
      type: "dokploy_schedule",
      name: "prune",
      attributes: {
        name: v.string("nightly-prune"),
        schedule_type: v.string("application"),
        service_id: v.ref(WEB),
        cron_expression: v.string("0 3 * * *"),
        command: v.string("node scripts/prune.js"),
      },
    },
  ],
};

/** A worker server with its SSH key, a private registry, and a tag. */
const infrastructure: Config = {
  ...DEFAULT_CONFIG,
  project: { ...DEFAULT_CONFIG.project, name: "infrastructure", dev: false },
  resources: [
    {
      key: "deploy",
      type: "dokploy_ssh_key",
      name: "deploy",
      attributes: {
        name: v.string("deploy"),
        public_key: v.variable("The public half of the deploy key", "ssh-ed25519 AAAA..."),
        private_key: v.secret(),
      },
    },
    {
      key: "worker",
      type: "dokploy_server",
      name: "worker",
      attributes: {
        name: v.string("worker-1"),
        ip_address: v.variable("The IP address of the worker server", "203.0.113.10"),
        ssh_key_id: v.resource("deploy"),
      },
    },
    {
      key: "ghcr",
      type: "dokploy_registry",
      name: "ghcr",
      attributes: {
        name: v.string("ghcr"),
        url: v.string("ghcr.io"),
        username: v.string("my-org-bot"),
        password: v.secret(),
        image_prefix: v.string("my-org"),
      },
    },
    {
      key: "production",
      type: "dokploy_tag",
      name: "production",
      attributes: { name: v.string("production"), color: v.string("#0a8a74") },
    },
  ],
};

export const PRESETS: Preset[] = [
  {
    id: "project",
    title: "Empty project",
    description: "A project with its production environment only.",
    config: { ...DEFAULT_CONFIG, project: { ...DEFAULT_CONFIG.project, dev: false } },
  },
  {
    id: "github-app",
    title: "GitHub app with a database",
    description: "An application from GitHub on an HTTPS domain, with a Postgres database.",
    config: {
      ...DEFAULT_CONFIG,
      applications: [githubApp],
      databases: [db("postgres", "app-db", false)],
    },
  },
  {
    id: "gitlab-app",
    title: "GitLab app",
    description: "An application from GitLab in the dev environment.",
    config: { ...DEFAULT_CONFIG, applications: [gitlabApp] },
  },
  {
    id: "docker-app",
    title: "Docker image",
    description: "An application from a Docker image on an HTTP domain, with a Redis cache.",
    config: {
      ...DEFAULT_CONFIG,
      project: { ...DEFAULT_CONFIG.project, dev: false },
      applications: [dockerApp],
      databases: [db("redis", "cache", false)],
    },
  },
  {
    id: "compose",
    title: "Compose stacks",
    description: "An inline compose stack on a domain and a compose stack from GitHub.",
    config: { ...DEFAULT_CONFIG, composes: [rawCompose, githubCompose] },
  },
  {
    id: "databases",
    title: "Databases with S3 backups",
    description: "One database of each engine, with a nightly backup to S3 for each one but Redis.",
    config: { ...DEFAULT_CONFIG, databases: allDatabases, backups },
  },
  {
    id: "notifications",
    title: "Notifications",
    description: "Deploy messages to Discord, Slack, and email.",
    config: { ...DEFAULT_CONFIG, notifications },
  },
  {
    id: "app-extras",
    title: "App with ports, mounts, and a cron",
    description:
      "A GitHub app with a port, a volume, a redirect, a nightly schedule, and resource limits.",
    config: appExtras,
  },
  {
    id: "infrastructure",
    title: "Worker server and registry",
    description: "A worker server with its SSH key, a private container registry, and a tag.",
    config: infrastructure,
  },
  {
    id: "full-stack",
    title: "Full stack",
    description:
      "Every block: applications, compose stacks, databases, backups, and notifications.",
    config: {
      ...DEFAULT_CONFIG,
      project: { name: "full-stack", description: "Managed by Terraform", dev: true },
      applications: [
        githubApp,
        gitlabApp,
        dockerApp,
        {
          ...dockerApp,
          environment: "dev",
          domain: { host: "whoami.dev.example.com", port: 80, https: false },
        },
      ],
      composes: [rawCompose, githubCompose],
      databases: allDatabases,
      backups,
      notifications,
    },
  },
];
