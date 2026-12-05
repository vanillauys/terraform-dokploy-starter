# terraform-dokploy-starter

A configurer for the [`vanillauys/dokploy`](https://github.com/vanillauys/terraform-provider-dokploy) Terraform provider. You configure your Dokploy server in the browser, and the app generates the Terraform files for it.

## Stack

- Bun for installs and scripts.
- React 19, Vite 8, TypeScript 7.
- TanStack Router (file routes in `src/routes`) with Zod-validated search params.
- Tailwind CSS v4, shadcn/ui (Base UI), and Rombo `tailwindcss-motion` for animation.
- oxlint (with `@shadcn/lint`), oxfmt, Husky, lint-staged, and gitleaks.
- nginx serves the static build in Docker.

## Run

1. Install the dependencies: `bun install`.
2. Start the dev server: `bun run dev`.

| Command             | What it does                              |
| ------------------- | ----------------------------------------- |
| `bun run dev`       | Starts Vite.                              |
| `bun run build`     | Checks the types, then builds `dist/`.    |
| `bun run check`     | Runs `tsc --noEmit`.                      |
| `bun run lint`      | Runs oxlint and the `@shadcn/lint` rules. |
| `bun run fmt`       | Formats the code with oxfmt.              |
| `bun run fmt:check` | Fails if a file is not formatted.         |

The pre-commit hook runs gitleaks, lint-staged, and `bun run check`. Install [gitleaks](https://github.com/gitleaks/gitleaks) locally.

## Docker

```sh
docker build -t terraform-dokploy-starter .
docker run -p 8080:8080 terraform-dokploy-starter
```
