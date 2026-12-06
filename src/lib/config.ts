import { z } from "zod";

import { DEFAULT_PROVIDER_VERSION, ProviderVersion } from "@/lib/provider-versions";
import { ExtraAttributes, ExtraResources } from "@/lib/resources/model";

const NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/;
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ONE_LINE = /^[^\r\n]*$/;
const CRON = /^\S+(\s+\S+){4}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MAX_ITEMS = 20;

/** A display name in Dokploy. The generator derives the Terraform names from it. */
const name = (fallback: string) =>
  z.string().trim().min(1).max(63).regex(NAME).default(fallback).catch(fallback);
const text = (max: number, fallback: string) =>
  z.string().trim().max(max).regex(ONE_LINE).default(fallback).catch(fallback);
const slug = (fallback: string) =>
  z.string().trim().min(1).max(100).regex(SLUG).default(fallback).catch(fallback);
const flag = (fallback: boolean) => z.boolean().default(fallback).catch(fallback);
const port = (fallback: number) =>
  z.number().int().min(1).max(65535).default(fallback).catch(fallback);
const hostname = (fallback: string) =>
  z.string().trim().toLowerCase().regex(HOST).default(fallback).catch(fallback);
const items = <T extends z.ZodType>(item: T, max = MAX_ITEMS) =>
  z.array(item).max(max).default([]).catch([]);

export const EnvironmentName = z
  .enum(["production", "dev"])
  .default("production")
  .catch("production");
export type EnvironmentName = z.infer<typeof EnvironmentName>;

export const EnvVar = z.object({
  key: z.string().max(100).regex(ENV_KEY).catch("KEY"),
  value: z.string().max(1000).regex(ONE_LINE).catch(""),
});
export type EnvVar = z.infer<typeof EnvVar>;

export const Domain = z.object({
  host: hostname("app.example.com"),
  port: port(3000),
  https: flag(true),
  extra: ExtraAttributes,
});
export type Domain = z.infer<typeof Domain>;

export const ComposeDomain = Domain.extend({
  serviceName: slug("web"),
});
export type ComposeDomain = z.infer<typeof ComposeDomain>;

const GitRepository = {
  owner: slug("my-org"),
  repository: slug("my-app"),
  branch: z.string().trim().min(1).max(255).regex(ONE_LINE).default("main").catch("main"),
};

export const GitHubSource = z.object({ type: z.literal("github"), ...GitRepository });
export const GitLabSource = z.object({
  type: z.literal("gitlab"),
  ...GitRepository,
  projectId: z.number().int().min(1).default(1).catch(1),
  pathNamespace: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(ONE_LINE)
    .default("my-org/my-app")
    .catch("my-org/my-app"),
});
export const DockerSource = z.object({
  type: z.literal("docker"),
  image: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^\S+$/)
    .default("nginx:alpine")
    .catch("nginx:alpine"),
});
export const RawSource = z.object({
  type: z.literal("raw"),
  composeFile: z
    .string()
    .max(20000)
    .default("services:\n  web:\n    image: nginx:alpine\n")
    .catch("services:\n  web:\n    image: nginx:alpine\n"),
});

export const BuildType = z
  .enum(["nixpacks", "dockerfile", "railpack", "heroku_buildpacks", "paketo_buildpacks", "static"])
  .default("nixpacks")
  .catch("nixpacks");
export type BuildType = z.infer<typeof BuildType>;

export const Application = z.object({
  name: name("app"),
  environment: EnvironmentName,
  source: z
    .discriminatedUnion("type", [GitHubSource, GitLabSource, DockerSource])
    .catch(() => DockerSource.parse({ type: "docker" })),
  buildType: BuildType,
  domain: Domain.nullable().default(null).catch(null),
  env: items(EnvVar, 50),
  extra: ExtraAttributes,
});
export type Application = z.infer<typeof Application>;

export const Compose = z.object({
  name: name("stack"),
  environment: EnvironmentName,
  source: z
    .discriminatedUnion("type", [RawSource, GitHubSource, GitLabSource])
    .catch(() => RawSource.parse({ type: "raw" })),
  composePath: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(ONE_LINE)
    .default("./docker-compose.yml")
    .catch("./docker-compose.yml"),
  domain: ComposeDomain.nullable().default(null).catch(null),
  extra: ExtraAttributes,
});
export type Compose = z.infer<typeof Compose>;

export const DatabaseEngine = z
  .enum(["postgres", "mysql", "mariadb", "mongo", "redis", "libsql"])
  .default("postgres")
  .catch("postgres");
export type DatabaseEngine = z.infer<typeof DatabaseEngine>;

export const Database = z.object({
  name: name("db"),
  engine: DatabaseEngine,
  environment: EnvironmentName,
  /** The database to create (postgres, mysql, mariadb) and the database to back up (all engines but redis). */
  databaseName: slug("app"),
  /** Not used by redis. */
  user: slug("app"),
  /** An empty value keeps the image that the provider selects. */
  dockerImage: z.string().trim().max(255).regex(/^\S*$/).default("").catch(""),
  /** Adds a `dokploy_backup` when `backups.enabled` is true. The generator ignores it for redis. */
  backup: flag(false),
  extra: ExtraAttributes,
});
export type Database = z.infer<typeof Database>;

export const Backups = z.object({
  enabled: flag(false),
  destinationName: name("backups"),
  providerName: text(63, "AWS"),
  endpoint: z.url().max(255).default("https://s3.amazonaws.com").catch("https://s3.amazonaws.com"),
  bucket: slug("my-backups"),
  region: slug("us-east-1"),
  schedule: z.string().trim().max(100).regex(CRON).default("0 3 * * *").catch("0 3 * * *"),
  keepLatestCount: z.number().int().min(1).max(1000).default(7).catch(7),
  /** More attributes for the `dokploy_destination` block. */
  destinationExtra: ExtraAttributes,
  /** More attributes for each `dokploy_backup` block. */
  backupExtra: ExtraAttributes,
});
export type Backups = z.infer<typeof Backups>;

export const NotificationEvents = z.object({
  appDeploy: flag(true),
  appBuildError: flag(true),
  databaseBackup: flag(false),
  volumeBackup: flag(false),
  dokployBackup: flag(false),
  dokployRestart: flag(false),
  dockerCleanup: flag(false),
  serverThreshold: flag(false),
});
export type NotificationEvents = z.infer<typeof NotificationEvents>;

const events = NotificationEvents.catch(() => NotificationEvents.parse({}));

export const DiscordNotification = z.object({
  type: z.literal("discord"),
  name: name("discord"),
  events,
  extra: ExtraAttributes,
});
export const SlackNotification = z.object({
  type: z.literal("slack"),
  name: name("slack"),
  channel: text(80, "#deploys"),
  events,
  extra: ExtraAttributes,
});
export const EmailNotification = z.object({
  type: z.literal("email"),
  name: name("email"),
  smtpServer: hostname("smtp.example.com"),
  smtpPort: port(587),
  username: text(255, "dokploy@example.com"),
  fromAddress: z.string().trim().max(255).regex(EMAIL).catch("dokploy@example.com"),
  toAddresses: z
    .array(z.string().trim().max(255).regex(EMAIL))
    .min(1)
    .max(MAX_ITEMS)
    .catch(["ops@example.com"]),
  events,
  extra: ExtraAttributes,
});
export const Notification = z.discriminatedUnion("type", [
  DiscordNotification,
  SlackNotification,
  EmailNotification,
]);
export type Notification = z.infer<typeof Notification>;

export const Project = z.object({
  name: name("my-project"),
  description: text(255, "Managed by Terraform"),
  /** Adds a `dev` environment beside the default `production` environment. */
  dev: flag(true),
  extra: ExtraAttributes,
  /** More attributes for the `dokploy_environment.dev` block. */
  devExtra: ExtraAttributes,
});
export type Project = z.infer<typeof Project>;

export const GitHubSettings = z.object({
  /** The name of the GitHub App in Dokploy. Terraform cannot create a GitHub App, so the files look it up. */
  providerName: name("my-github-app"),
});

export const GitLabSettings = z.object({
  name: name("gitlab"),
  /** An empty value means gitlab.com. */
  url: z
    .union([z.url().max(255), z.literal("")])
    .default("")
    .catch(""),
  groupName: z.string().trim().max(255).regex(ONE_LINE).default("").catch(""),
});

/** The complete user configuration. A share link holds this value, so each field has a fallback. */
export const Config = z.object({
  version: ProviderVersion.default(DEFAULT_PROVIDER_VERSION).catch(DEFAULT_PROVIDER_VERSION),
  project: Project.catch(() => Project.parse({})),
  github: GitHubSettings.catch(() => GitHubSettings.parse({})),
  gitlab: GitLabSettings.catch(() => GitLabSettings.parse({})),
  applications: items(Application),
  composes: items(Compose),
  databases: items(Database),
  backups: Backups.catch(() => Backups.parse({})),
  notifications: items(Notification),
  /** Resources and data sources of any type of the provider, beside the preset blocks. */
  resources: ExtraResources,
});
export type Config = z.infer<typeof Config>;

export const DEFAULT_CONFIG: Config = Config.parse({});
