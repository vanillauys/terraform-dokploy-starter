import { createContext, useContext } from "react";

import { TILES } from "@/components/element-tile";
import type { Config } from "@/lib/config";
import { type ExtraResource, type RefTarget, refTargetKey } from "@/lib/resources/model";
import { typeTitle } from "@/lib/resources/names";

/** A block of the config that a reference can point to. */
export interface RefCandidate {
  /** `refTargetKey` of the target. */
  key: string;
  target: RefTarget;
  /** The name that the user gave the block. */
  label: string;
  /** What the block is, for example "Application" or "PostgreSQL database". */
  kind: string;
  /** The block type, with `data.` for a data source. */
  type: string;
  /** The Terraform address, for example `dokploy_application.web`. */
  address: string;
}

export interface ResourceEnv {
  candidates: readonly RefCandidate[];
  /** The config now, for a new resource that must not reuse a key. */
  getConfig: () => Config | undefined;
  /** Adds a resource that a reference links to, and announces it. */
  add: (resource: ExtraResource) => void;
}

export const ResourceEnvContext = createContext<ResourceEnv>({
  candidates: [],
  getConfig: () => undefined,
  add: () => undefined,
});

export function useResourceEnv(): ResourceEnv {
  return useContext(ResourceEnvContext);
}

/** Lists each block of the config that a reference can point to, in the order of the parts. */
export function buildCandidates(
  config: Config,
  targets: ReadonlyMap<string, string>,
): RefCandidate[] {
  const out: RefCandidate[] = [];
  const add = (target: RefTarget, label: string, kind: string, type: string) => {
    const key = refTargetKey(target);
    const address = targets.get(key);
    if (address !== undefined) out.push({ key, target, label, kind, type, address });
  };
  add({ kind: "project" }, config.project.name, "Project", "dokploy_project");
  add(
    { kind: "environment", environment: "production" },
    "production",
    "Environment",
    "dokploy_environment",
  );
  add({ kind: "environment", environment: "dev" }, "dev", "Environment", "dokploy_environment");
  config.applications.forEach((a, index) =>
    add({ kind: "application", index }, a.name, "Application", "dokploy_application"),
  );
  config.composes.forEach((c, index) =>
    add({ kind: "compose", index }, c.name, "Compose service", "dokploy_compose"),
  );
  config.databases.forEach((d, index) =>
    add(
      { kind: "database", index },
      d.name,
      `${TILES[d.engine].name} database`,
      `dokploy_${d.engine}`,
    ),
  );
  config.notifications.forEach((n, index) =>
    add(
      { kind: "notification", index },
      n.name,
      `${TILES[n.type].name} notification`,
      `dokploy_${n.type}_notification`,
    ),
  );
  add(
    { kind: "destination" },
    config.backups.destinationName,
    "S3 destination",
    "dokploy_destination",
  );
  add({ kind: "github" }, config.github.providerName, "GitHub App", "data.dokploy_github_provider");
  add({ kind: "gitlab" }, config.gitlab.name, "GitLab provider", "dokploy_gitlab_provider");
  for (const r of config.resources) {
    const data = r.mode === "data";
    add(
      { kind: "resource", key: r.key },
      r.name,
      data ? `${typeTitle(r.type)} (data source)` : typeTitle(r.type),
      data ? `data.${r.type}` : r.type,
    );
  }
  return out;
}

/** The Terraform traversal of a reference, for example `dokploy_project.main.production_environment_id`. */
export function refText(address: string, target: RefTarget, attribute: string): string {
  const production = target.kind === "environment" && target.environment === "production";
  return `${address}.${production ? "production_environment_id" : attribute}`;
}
