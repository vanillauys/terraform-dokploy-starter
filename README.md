# Dokploy Starter

Dokploy Starter is a static web app that generates Terraform files for the [`vanillauys/dokploy`](https://registry.terraform.io/providers/vanillauys/dokploy/latest) provider. You configure your Dokploy server in the browser. The app gives you the `.tf` files to copy or download.

All generation runs in the browser. The site is static files behind nginx. It has no backend, no API, and no analytics.

## Features

- A builder: one tile for each part of the server (project, services, databases, backups, notifications, resources). A tile opens the panel of its part and shows its status.
- Ten presets, from an empty project to a full stack.
- A project with a production environment and an optional dev environment.
- Applications from GitHub, GitLab, or a Docker image, with a domain and HTTPS.
- Compose stacks from inline YAML, GitHub, or GitLab.
- Databases: PostgreSQL, MySQL, MariaDB, MongoDB, Redis, and libSQL.
- S3 backups for the databases.
- Notifications to Discord, Slack, and email.
- A Resources part for any resource or data source of the provider, with a form from the provider schema. See [Resources](#resources).
- "More settings" on each preset item, for the arguments that the preset form does not show.
- A live preview of the file of the open part, with the changed lines marked and a copy button.
- A file list and a full-width code view. Each part has its own file: `project.tf`, `services.tf`, `databases.tf`, `backups.tf`, `notifications.tf`, `resources.tf`.
- A `.zip` download of all files.
- A share link that holds the full config.
- Keyboard shortcuts. Press `?` on the page to see them.
- On a phone: a bottom bar with the download, the share link, and a sheet with the files.

The form never asks for a secret. Each password, token, and API key becomes a `sensitive` Terraform variable. When the argument has a write-only form, the variable is also `ephemeral` and feeds the write-only argument, so Terraform does not keep the value in the state. Each secret of the preset parts has a write-only form. Some extra resources have a secret argument with no write-only form: Terraform keeps that value in the state, and the generated `README.md` lists each one. The files need Terraform 1.11 or later.

## Resources

The Resources part adds any of the 54 resource types and 48 data sources of the provider. Press `r` or select "Add a resource" to open the picker. Each type has an example that is a working start, or you can start empty. The form comes from the provider schema: the required attributes first, then the common ones, then all attributes behind a filter. A value can be a literal, a reference to another block of the config, an input variable, or a secret variable. A reference follows its target when you move, copy, or remove an item.

The resource types, by category:

- Services: `application`, `compose`, `libsql`, `mariadb`, `mongo`, `mysql`, `postgres`, `redis`.
- Service settings: `domain`, `environment_variables`, `mount`, `patch`, `port`, `preview_deployment`, `redirect`, `schedule`, `security`.
- Projects: `environment`, `project`, `tag`.
- Backups: `backup`, `destination`, `web_server_backup`, `volume_backup`.
- Notifications: `custom_notification`, `discord_notification`, `email_notification`, `gotify_notification`, `lark_notification`, `mattermost_notification`, `teams_notification`, `ntfy_notification`, `pushover_notification`, `resend_notification`, `slack_notification`, `telegram_notification`.
- Git providers: `azure_devops_provider`, `bitbucket_provider`, `gitea_provider`, `gitlab_provider`.
- Infrastructure: `certificate`, `web_server_settings`, `network`, `registry`, `server`, `ssh_key`.
- Organization: `api_key`, `organization`, `organization_sign_in_requirement`, `user`, `user_permissions`.
- Integrations: `ai`, `telemetry_provider`, `vault_provider`.

Each name has the `dokploy_` prefix in Terraform. The data sources: `application`, `compose`, `libsql`, `mariadb`, `mongo`, `mysql`, `postgres`, `redis`, `domain`, `mount`, `patch`, `port`, `redirect`, `schedule`, `security`, `environment`, `project`, `tag`, `backup`, `destination`, `volume_backup`, `custom_notification`, `discord_notification`, `email_notification`, `gotify_notification`, `lark_notification`, `mattermost_notification`, `teams_notification`, `ntfy_notification`, `pushover_notification`, `resend_notification`, `slack_notification`, `telegram_notification`, `azure_devops_provider`, `bitbucket_provider`, `gitea_provider`, `github_provider`, `gitlab_provider`, `certificate`, `network`, `registry`, `server`, `ssh_key`, `organization`, `user`, `ai`, `telemetry_provider`, `vault_provider`.

The extra resources need the provider schema, which the page loads from `public/schemas/`. While it loads, the page waits to show the files, so that they never leave out your resources.

## The share link

The full config is in the `c` search param: `/?c=1.<payload>`.

- `1.` is the version of the encoding.
- `<payload>` is the config JSON, compressed with raw deflate and encoded as base64url without padding.
- The JSON holds only the values that are not the default. A `type` key always stays.
- A missing, damaged, or unknown value gives the default config.

Do not put a secret in the form. The link holds all of the config. Give the link only to people that can see the config.

## Run

1. Install the dependencies: `bun install`.
2. Start the dev server: `bun run dev`.

| Command                   | What it does                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`             | Starts Vite.                                                                                                           |
| `bun run build`           | Checks the types, builds `dist/`, then writes `dist/llms-full.txt`.                                                    |
| `bun run llms:full`       | Writes `dist/llms-full.txt` from `public/llms.txt`, the presets, the provider types, and the Zod schema of the config. |
| `bun run test`            | Runs the Vitest tests.                                                                                                 |
| `bun run presets:check`   | Writes each preset to `.presets/`, then runs `terraform validate` and `terraform fmt -check`.                          |
| `bun run resources:check` | Writes the example of each resource type to `.resources/`, then validates and formats each one.                        |
| `bun run test:e2e`        | Runs the Playwright tests. Set `PLAYWRIGHT_CHROME_PATH` on NixOS.                                                      |
| `bun run schema:fetch`    | Gets the provider schema into `public/schemas/`. It needs Terraform.                                                   |
| `bun run check`           | Runs `tsc --noEmit`.                                                                                                   |
| `bun run lint`            | Runs oxlint and the `@shadcn/lint` rules.                                                                              |
| `bun run fmt`             | Formats the code with oxfmt.                                                                                           |
| `bun run fmt:check`       | Fails if a file is not formatted.                                                                                      |

The pre-commit hook runs gitleaks, lint-staged, and `bun run check`. Install [gitleaks](https://github.com/gitleaks/gitleaks) locally.

The public origin of the site is `SITE_URL` in `vite.config.ts`. The build writes it into `index.html`, `robots.txt`, and `sitemap.xml`. Change it there when the domain is final.

## Docker

The image builds the app and serves `dist/` with nginx on port 8080. nginx sets the cache headers and the security headers, including a strict Content-Security-Policy. `/healthz` gives `ok`.

```sh
docker build -t terraform-dokploy-starter .
docker run -p 8080:8080 terraform-dokploy-starter
```

## Docker Compose

`compose.yaml` has two services:

- `web`: the production image on port 8080. Set `WEB_PORT` to use a different port.
- `dev`: the Vite dev server on port 5173, in the `dev` profile. Set `DEV_PORT` to use a different port.

```sh
# Start the production image.
docker compose up --build -d web

# Build the production image again after each change.
docker compose up --build --watch web

# Start the dev server. Watch mode syncs each source change into the container.
# A change in package.json or bun.lock builds the image again.
docker compose --profile dev up --build --watch dev

# Stop all services.
docker compose down
```

## License

[MIT](LICENSE). Copyright (c) 2026 Wihan Uys.

Dokploy Starter is an unofficial tool. It is not affiliated with Dokploy or HashiCorp.
