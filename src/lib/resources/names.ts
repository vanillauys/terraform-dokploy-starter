/** The names and the picker categories of the provider types. This module has no data, so the page can load it early. */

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
  dokploy_azure_devops_provider: "Azure DevOps provider",
  dokploy_ntfy_notification: "ntfy notification",
  dokploy_organization_sign_in_requirement: "Sign-in requirement",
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
  dokploy_preview_deployment: "Service settings",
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
  dokploy_organization_sign_in_requirement: "Organization",
  dokploy_user: "Organization",
  dokploy_user_permissions: "Organization",
  dokploy_api_key: "Organization",
};

/** The picker category of a type. */
export function typeCategory(type: string): Category {
  const known = CATEGORY_OF[type];
  if (known !== undefined) return known;
  if (type.endsWith("_notification")) return "Notifications";
  if (/^dokploy_(github|gitlab|gitea|bitbucket|azure_devops)_provider$/.test(type))
    return "Git providers";
  return "Integrations";
}

/** The display title of a type, for example `SSH key` for `dokploy_ssh_key`. */
export function typeTitle(type: string): string {
  const known = TITLES[type];
  if (known !== undefined) return known;
  const words = type.replace(/^dokploy_/, "").split("_");
  const text = words.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
