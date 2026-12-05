# AGENTS.md

This file holds the rules for each coding agent and each person who changes this repository.

## What this is

A static web app that generates Terraform files for the [`vanillauys/dokploy`](https://github.com/vanillauys/terraform-provider-dokploy) provider. The user configures a Dokploy server in the browser, and the app gives `.tf` files to copy or download. All logic runs in the browser. There is no backend.

## Rules

- Use Bun for each install and script. Do not use npm or npx.
- Keep the app static. Do not add a server, an API route, or a runtime env value.
- Validate each external input with Zod. This includes URL search params (`validateSearch` on each route) and each JSON file that the app loads. Use `.catch()` with Zod 4. Do not use `@tanstack/zod-adapter`.
- Do not use `any`, a non-null assertion (`!`), or a type cast to silence the compiler. Infer types from the Zod schemas with `z.infer`.
- Put routes in `src/routes`. Do not edit `src/routeTree.gen.ts`. The router plugin writes it, and the repo keeps it.
- Use the shadcn components in `src/components/ui`. Add a component with `bunx --bun shadcn@latest add <name>`. Add a variant there before you restyle a component with `className`.
- Use the theme tokens in `src/index.css`. Do not hard-code a color.
- Use the Rombo `motion-*` classes for animation.

## Before a commit

Run these commands. Each one must pass. The pre-commit hook and CI run them too.

```sh
bun run fmt
bun run lint
bun run build
```
