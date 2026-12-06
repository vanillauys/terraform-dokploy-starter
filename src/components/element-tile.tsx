import {
  Bell,
  Blocks,
  Boxes,
  Database,
  FolderKanban,
  HardDriveUpload,
  Layers,
  type LucideIcon,
  Mail,
  MessageCircle,
} from "lucide-react";

import { type TechName, TechIcon } from "@/components/tech-icon";
import { cn } from "@/lib/utils";

export type TileKind =
  | "project"
  | "services"
  | "databases"
  | "notifications"
  | "resources"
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

type Tile = { name: string } & (
  | { tech: TechName; glyph?: undefined; className?: undefined }
  | { tech?: undefined; glyph: LucideIcon; className: string }
);

/** A technology has its Devicon logo. A block kind without a brand has a lucide glyph on a tinted tile. */
export const TILES: Record<TileKind, Tile> = {
  project: { name: "Project", glyph: FolderKanban, className: "tile-project" },
  services: { name: "Services", glyph: Boxes, className: "tile-services" },
  databases: { name: "Databases", glyph: Database, className: "tile-databases" },
  notifications: { name: "Notifications", glyph: Bell, className: "tile-notify" },
  resources: { name: "Resources", glyph: Blocks, className: "tile-resources" },
  github: { name: "GitHub", tech: "github" },
  gitlab: { name: "GitLab", tech: "gitlab" },
  docker: { name: "Docker image", tech: "docker" },
  compose: { name: "Compose", glyph: Layers, className: "tile-compose" },
  postgres: { name: "PostgreSQL", tech: "postgresql" },
  mysql: { name: "MySQL", tech: "mysql" },
  mariadb: { name: "MariaDB", tech: "mariadb" },
  mongo: { name: "MongoDB", tech: "mongodb" },
  redis: { name: "Redis", tech: "redis" },
  libsql: { name: "libSQL", glyph: Database, className: "tile-libsql" },
  backup: { name: "S3 backups", glyph: HardDriveUpload, className: "tile-backup" },
  discord: { name: "Discord", glyph: MessageCircle, className: "tile-notify" },
  slack: { name: "Slack", tech: "slack" },
  email: { name: "Email", glyph: Mail, className: "tile-notify" },
};

export const TILE_SIZES = {
  sm: { box: "size-6 rounded-sm", icon: "size-4" },
  md: { box: "size-8 rounded-md", icon: "size-5" },
  lg: { box: "size-11 rounded-lg", icon: "size-7" },
};

/** A decorative mark. The text next to it must name the kind, so screen readers skip the tile. */
export function ElementTile({
  kind,
  size = "md",
  className,
}: {
  kind: TileKind;
  size?: keyof typeof TILE_SIZES;
  className?: string;
}) {
  const tile = TILES[kind];
  const Glyph = tile.glyph;
  return (
    <span
      aria-hidden="true"
      title={tile.name}
      data-tile={kind}
      className={cn(
        "inline-flex shrink-0 items-center justify-center select-none",
        Glyph ? cn("tile", tile.className) : "border bg-card",
        TILE_SIZES[size].box,
        className,
      )}
    >
      {Glyph ? (
        <Glyph aria-hidden="true" className={TILE_SIZES[size].icon} strokeWidth={1.75} />
      ) : (
        tile.tech && <TechIcon name={tile.tech} className={TILE_SIZES[size].icon} />
      )}
    </span>
  );
}
