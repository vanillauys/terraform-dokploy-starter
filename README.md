# Dokploy Starter

Dokploy Starter is a static web app that generates Terraform files for the [`vanillauys/dokploy`](https://registry.terraform.io/providers/vanillauys/dokploy/latest) provider. You configure your Dokploy server in the browser. The app gives you the `.tf` files to copy or download.

All generation runs in the browser. The site is static files behind nginx. It has no backend, no API, and no analytics.

## Features

- A builder: one tile for each part of the server (project, services, databases, backups, notifications). A tile opens the panel of its part and shows its status.
- Eight presets, from an empty project to a full stack.
- A project with a production environment and an optional dev environment.
- Applications from GitHub, GitLab, or a Docker image, with a domain and HTTPS.
- Compose stacks from inline YAML, GitHub, or GitLab.
- Databases: PostgreSQL, MySQL, MariaDB, MongoDB, Redis, and libSQL.
- S3 backups for the databases.
- Notifications to Discord, Slack, and email.
- A live preview of the file of the open part, with the changed lines marked and a copy button.
- A file list and a full-width code view. Each part has its own file: `project.tf`, `services.tf`, `databases.tf`, `backups.tf`, `notifications.tf`.
- A `.zip` download of all files.
- A share link that holds the full config.
- Keyboard shortcuts. Press `?` on the page to see them.
- On a phone: a bottom bar with the download, the share link, and a sheet with the files.

The form never asks for a secret. Each password, token, and API key becomes a `sensitive`, `ephemeral` Terraform variable. The files send it to a write-only argument, so Terraform does not keep it in the state. The files need Terraform 1.11 or later.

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

| Command                 | What it does                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `bun run dev`           | Starts Vite.                                                                                       |
| `bun run build`         | Checks the types, builds `dist/`, then writes `dist/llms-full.txt`.                                |
| `bun run llms:full`     | Writes `dist/llms-full.txt` from `public/llms.txt`, the presets, and the Zod schema of the config. |
| `bun run test`          | Runs the Vitest tests.                                                                             |
| `bun run presets:check` | Writes each preset to `.presets/`, then runs `terraform validate` and `terraform fmt -check`.      |
| `bun run schema:fetch`  | Gets the provider schema into `public/schemas/`. It needs Terraform.                               |
| `bun run check`         | Runs `tsc --noEmit`.                                                                               |
| `bun run lint`          | Runs oxlint and the `@shadcn/lint` rules.                                                          |
| `bun run fmt`           | Formats the code with oxfmt.                                                                       |
| `bun run fmt:check`     | Fails if a file is not formatted.                                                                  |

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
