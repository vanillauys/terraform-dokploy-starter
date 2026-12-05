import { cn } from "@/lib/utils";

export type TileKind =
  | "project"
  | "github"
  | "gitlab"
  | "docker"
  | "compose"
  | "postgres"
  | "mysql"
  | "mariadb"
  | "mongo"
  | "redis"
  | "libsql"
  | "backup"
  | "discord"
  | "slack"
  | "email";

/** Each block kind has a two-letter mark, like an element in a periodic table. */
export const TILES: Record<TileKind, { symbol: string; name: string; className: string }> = {
  project: { symbol: "Pj", name: "Project", className: "tile-project" },
  github: { symbol: "Gh", name: "GitHub", className: "tile-github" },
  gitlab: { symbol: "Gl", name: "GitLab", className: "tile-gitlab" },
  docker: { symbol: "Dk", name: "Docker image", className: "tile-docker" },
  compose: { symbol: "Cp", name: "Compose", className: "tile-compose" },
  postgres: { symbol: "Pg", name: "PostgreSQL", className: "tile-postgres" },
  mysql: { symbol: "My", name: "MySQL", className: "tile-mysql" },
  mariadb: { symbol: "Ma", name: "MariaDB", className: "tile-mariadb" },
  mongo: { symbol: "Mo", name: "MongoDB", className: "tile-mongo" },
  redis: { symbol: "Rd", name: "Redis", className: "tile-redis" },
  libsql: { symbol: "Ls", name: "libSQL", className: "tile-libsql" },
  backup: { symbol: "S3", name: "S3 backups", className: "tile-backup" },
  discord: { symbol: "Dc", name: "Discord", className: "tile-notify" },
  slack: { symbol: "Sl", name: "Slack", className: "tile-notify" },
  email: { symbol: "Em", name: "Email", className: "tile-notify" },
};

const SIZES = {
  sm: "size-6 rounded-sm text-xs",
  md: "size-8 rounded-md text-sm",
  lg: "size-11 rounded-lg text-base",
};

/** A decorative mark. The text next to it must name the kind, so screen readers skip the tile. */
export function ElementTile({
  kind,
  size = "md",
  className,
}: {
  kind: TileKind;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const tile = TILES[kind];
  return (
    <span
      aria-hidden="true"
      title={tile.name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center tile font-heading font-semibold tracking-tight font-semi-expanded select-none",
        tile.className,
        SIZES[size],
        className,
      )}
    >
      {tile.symbol}
    </span>
  );
}
