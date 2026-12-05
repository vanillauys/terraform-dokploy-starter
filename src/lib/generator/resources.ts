import type {
  Application,
  Compose,
  Config,
  Database,
  EnvironmentName,
  EnvVar,
  Notification,
  NotificationEvents,
} from "@/lib/config";
import {
  attr,
  type Attribute,
  blank,
  block,
  type Block,
  type BodyItem,
  bool,
  comment,
  type Expr,
  heredoc,
  list,
  num,
  object,
  ref,
  str,
} from "@/lib/hcl";

import type { Context } from "./context";

const PROJECT = "dokploy_project.main";
const DEV = "dokploy_environment.dev";
const GITHUB = "data.dokploy_github_provider.main";
const GITLAB = "dokploy_gitlab_provider.main";
const DESTINATION = "dokploy_destination.main";

/** Joins the attribute groups of one block with blank lines, and leaves out the empty groups. */
function body(...groups: BodyItem[][]): BodyItem[] {
  const out: BodyItem[] = [];
  for (const group of groups.filter((g) => g.length > 0)) {
    if (out.length > 0) out.push(blank());
    out.push(...group);
  }
  return out;
}

function resource(type: string, label: string, ...groups: BodyItem[][]): Block {
  return block("resource", [type, label], body(...groups));
}

function writeOnly(name: string, value: Expr): Attribute[] {
  return [attr(`${name}_wo`, value), attr(`${name}_wo_version`, num(1))];
}

function envFile(vars: EnvVar[]): Attribute[] {
  if (vars.length === 0) return [];
  return [attr("env", heredoc(vars.map((v) => `${v.key}=${v.value}`).join("\n")))];
}

function environmentId(config: Config, env: EnvironmentName): Expr {
  return env === "dev" && config.project.dev
    ? ref(`${DEV}.id`)
    : ref(`${PROJECT}.production_environment_id`);
}

type GitSource = Extract<Application["source"] | Compose["source"], { type: "github" | "gitlab" }>;

function gitSource(source: GitSource): Attribute {
  const repo = [
    attr("owner", str(source.owner)),
    attr("repository", str(source.repository)),
    attr("branch", str(source.branch)),
  ];
  if (source.type === "github") {
    return attr("github", object([...repo, attr("github_id", ref(`${GITHUB}.id`))]));
  }
  return attr(
    "gitlab",
    object([
      ...repo,
      attr("gitlab_id", ref(`${GITLAB}.id`)),
      attr("project_id", num(source.projectId)),
      attr("path_namespace", str(source.pathNamespace)),
    ]),
  );
}

function usesSource(config: Config, type: "github" | "gitlab"): boolean {
  return [...config.applications, ...config.composes].some((s) => s.source.type === type);
}

export function projectFile(config: Config, ctx: Context): BodyItem[] {
  const { project } = config;
  const out: BodyItem[] = [
    comment('Dokploy creates the default "production" environment with the project.'),
    resource("dokploy_project", "main", [
      attr("name", str(project.name)),
      attr("description", str(project.description)),
    ]),
  ];
  if (project.dev) {
    out.push(
      resource("dokploy_environment", "dev", [
        attr("project_id", ref(`${PROJECT}.id`)),
        attr("name", str("dev")),
      ]),
    );
  }
  if (usesSource(config, "github")) {
    out.push(
      comment(
        "Terraform cannot create a GitHub App. Install one in Dokploy (Git > GitHub) first.\nThe files look it up by its name.",
      ),
      block(
        "data",
        ["dokploy_github_provider", "main"],
        [attr("name", str(config.github.providerName))],
      ),
    );
  }
  if (usesSource(config, "gitlab")) {
    const { gitlab } = config;
    const applicationId = ctx.variable("gitlab_application_id", {
      description: "The application ID of the GitLab OAuth application.",
      sensitive: false,
      ephemeral: false,
      example: "",
    });
    out.push(
      comment("After the apply, open Git > GitLab in Dokploy and authorize the application once."),
      resource(
        "dokploy_gitlab_provider",
        "main",
        [
          attr("name", str(gitlab.name)),
          attr("application_id", applicationId),
          ...(gitlab.url === "" ? [] : [attr("gitlab_url", str(gitlab.url))]),
          ...(gitlab.groupName === "" ? [] : [attr("group_name", str(gitlab.groupName))]),
        ],
        writeOnly(
          "secret",
          ctx.secret("gitlab_secret", "The secret of the GitLab OAuth application."),
        ),
      ),
    );
  }
  return out;
}

function domain(
  ctx: Context,
  label: string,
  parent: Attribute[],
  d: { host: string; port: number; https: boolean },
): Block {
  return resource("dokploy_domain", ctx.label("dokploy_domain", label, "domain"), [
    ...parent,
    attr("host", str(d.host)),
    attr("port", num(d.port)),
    attr("https", bool(d.https)),
    attr("certificate_type", str(d.https ? "letsencrypt" : "none")),
  ]);
}

export function applicationsFile(config: Config, ctx: Context): BodyItem[] {
  return config.applications.flatMap((app) => {
    const label = ctx.label("dokploy_application", app.name, "app");
    const source =
      app.source.type === "docker"
        ? [attr("docker", object([attr("image", str(app.source.image))]))]
        : [gitSource(app.source)];
    const build =
      app.source.type === "docker"
        ? []
        : [attr("build", object([attr("type", str(app.buildType))]))];
    const out: BodyItem[] = [
      resource(
        "dokploy_application",
        label,
        [
          attr("name", str(app.name)),
          attr("environment_id", environmentId(config, app.environment)),
        ],
        source,
        build,
        envFile(app.env),
      ),
    ];
    if (app.domain !== null) {
      out.push(
        domain(
          ctx,
          label,
          [attr("application_id", ref(`dokploy_application.${label}.id`))],
          app.domain,
        ),
      );
    }
    return out;
  });
}

export function composeFile(config: Config, ctx: Context): BodyItem[] {
  return config.composes.flatMap((c) => {
    const label = ctx.label("dokploy_compose", c.name, "compose");
    const source =
      c.source.type === "raw"
        ? [attr("raw", object([attr("compose_file", heredoc(c.source.composeFile))]))]
        : [gitSource(c.source)];
    const path = c.source.type === "raw" ? [] : [attr("compose_path", str(c.composePath))];
    const out: BodyItem[] = [
      resource(
        "dokploy_compose",
        label,
        [
          attr("name", str(c.name)),
          attr("environment_id", environmentId(config, c.environment)),
          ...path,
        ],
        source,
      ),
    ];
    if (c.domain !== null) {
      out.push(
        domain(
          ctx,
          label,
          [
            attr("compose_id", ref(`dokploy_compose.${label}.id`)),
            attr("service_name", str(c.domain.serviceName)),
          ],
          c.domain,
        ),
      );
    }
    return out;
  });
}

const HAS_DATABASE_NAME = new Set(["postgres", "mysql", "mariadb"]);
const HAS_ROOT_PASSWORD = new Set(["mysql", "mariadb"]);

export interface DatabaseResource {
  database: Database;
  address: string;
}

export function databasesFile(
  config: Config,
  ctx: Context,
): { items: BodyItem[]; resources: DatabaseResource[] } {
  const resources: DatabaseResource[] = [];
  const items = config.databases.map((db) => {
    const type = `dokploy_${db.engine}`;
    const label = ctx.label(type, db.name, "db");
    resources.push({ database: db, address: `${type}.${label}` });
    const secrets = writeOnly(
      "database_password",
      ctx.secret(
        `${db.engine}_${label}_password`,
        `The password of the ${db.engine} database "${db.name}".`,
      ),
    );
    if (HAS_ROOT_PASSWORD.has(db.engine)) {
      secrets.push(
        ...writeOnly(
          "database_root_password",
          ctx.secret(
            `${db.engine}_${label}_root_password`,
            `The root password of the ${db.engine} database "${db.name}".`,
          ),
        ),
      );
    }
    return resource(
      type,
      label,
      [
        attr("name", str(db.name)),
        attr("environment_id", environmentId(config, db.environment)),
        ...(HAS_DATABASE_NAME.has(db.engine) ? [attr("database_name", str(db.databaseName))] : []),
        ...(db.engine === "redis" ? [] : [attr("database_user", str(db.user))]),
        ...(db.dockerImage === "" ? [] : [attr("docker_image", str(db.dockerImage))]),
      ],
      secrets,
    );
  });
  return { items, resources };
}

export function backupsFile(config: Config, ctx: Context, dbs: DatabaseResource[]): BodyItem[] {
  const { backups } = config;
  const targets = dbs.filter((d) => d.database.backup && d.database.engine !== "redis");
  if (!backups.enabled || targets.length === 0) return [];
  const out: BodyItem[] = [
    resource(
      "dokploy_destination",
      "main",
      [
        attr("name", str(backups.destinationName)),
        attr("provider_name", str(backups.providerName)),
        attr("endpoint", str(backups.endpoint)),
        attr("bucket", str(backups.bucket)),
        attr("region", str(backups.region)),
      ],
      writeOnly("access_key", ctx.secret("s3_access_key", "The access key of the S3 bucket.")),
      writeOnly(
        "secret_access_key",
        ctx.secret("s3_secret_access_key", "The secret key of the S3 bucket."),
      ),
    ),
  ];
  for (const { database, address } of targets) {
    const label = ctx.label("dokploy_backup", address.replace(/^dokploy_/, ""), "backup");
    out.push(
      resource("dokploy_backup", label, [
        attr("service_id", ref(`${address}.id`)),
        attr("service_type", str(database.engine)),
        attr("database", str(database.databaseName)),
        attr("prefix", str(`${label}/`)),
        attr("cron_expression", str(backups.schedule)),
        attr("destination_id", ref(`${DESTINATION}.id`)),
        attr("keep_latest_count", num(backups.keepLatestCount)),
      ]),
    );
  }
  return out;
}

const EVENTS: [keyof NotificationEvents, string][] = [
  ["appDeploy", "app_deploy"],
  ["appBuildError", "app_build_error"],
  ["databaseBackup", "database_backup"],
  ["volumeBackup", "volume_backup"],
  ["dokployBackup", "dokploy_backup"],
  ["dokployRestart", "dokploy_restart"],
  ["dockerCleanup", "docker_cleanup"],
  ["serverThreshold", "server_threshold"],
];

function notification(n: Notification, ctx: Context): Block {
  const type = `dokploy_${n.type}_notification`;
  const label = ctx.label(type, n.name, n.type);
  const events = EVENTS.filter(([key]) => n.events[key]).map(([, name]) => attr(name, bool(true)));
  const what = `the ${n.type} notification "${n.name}"`;
  switch (n.type) {
    case "discord":
      return resource(
        type,
        label,
        [attr("name", str(n.name))],
        writeOnly(
          "webhook_url",
          ctx.secret(`discord_${label}_webhook_url`, `The webhook URL of ${what}.`),
        ),
        events,
      );
    case "slack":
      return resource(
        type,
        label,
        [attr("name", str(n.name)), attr("channel", str(n.channel))],
        writeOnly(
          "webhook_url",
          ctx.secret(`slack_${label}_webhook_url`, `The webhook URL of ${what}.`),
        ),
        events,
      );
    case "email":
      return resource(
        type,
        label,
        [
          attr("name", str(n.name)),
          attr("smtp_server", str(n.smtpServer)),
          attr("smtp_port", num(n.smtpPort)),
          attr("username", str(n.username)),
          attr("from_address", str(n.fromAddress)),
          attr("to_addresses", list(n.toAddresses.map(str))),
        ],
        writeOnly(
          "password",
          ctx.secret(`email_${label}_password`, `The SMTP password of ${what}.`),
        ),
        events,
      );
  }
}

export function notificationsFile(config: Config, ctx: Context): BodyItem[] {
  return config.notifications.map((n) => notification(n, ctx));
}
