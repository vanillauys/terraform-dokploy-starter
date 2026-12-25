import {
  Activity,
  AppWindow,
  Archive,
  Bell,
  BellRing,
  Building2,
  CalendarClock,
  Container,
  EthernetPort,
  Eye,
  FileBadge,
  FileDiff,
  GitBranch,
  Globe,
  HardDrive,
  KeyRound,
  LogIn,
  type LucideIcon,
  Mail,
  MessageSquare,
  Network,
  Send,
  Server,
  ServerCog,
  Settings2,
  ShieldCheck,
  Signpost,
  Sparkles,
  Tag,
  User,
  UserCog,
  Variable,
  Webhook,
} from "lucide-react";

import { ElementTile, TILE_SIZES, type TileKind } from "@/components/element-tile";
import { TechIcon, type TechName } from "@/components/tech-icon";
import type { Category } from "@/lib/resources/names";
import { cn } from "@/lib/utils";

/** The types that have an element tile of the preset parts. */
const TILES: Readonly<Record<string, TileKind>> = {
  dokploy_project: "project",
  dokploy_compose: "compose",
  dokploy_postgres: "postgres",
  dokploy_mysql: "mysql",
  dokploy_mariadb: "mariadb",
  dokploy_mongo: "mongo",
  dokploy_redis: "redis",
  dokploy_libsql: "libsql",
  dokploy_github_provider: "github",
  dokploy_gitlab_provider: "gitlab",
  dokploy_destination: "backup",
  dokploy_backup: "backup",
  dokploy_discord_notification: "discord",
  dokploy_slack_notification: "slack",
  dokploy_email_notification: "email",
};

/** The types with a brand logo. */
const TECH: Readonly<Record<string, TechName>> = {
  dokploy_azure_devops_provider: "azuredevops",
  dokploy_bitbucket_provider: "bitbucket",
  dokploy_gitea_provider: "gitea",
  dokploy_mattermost_notification: "mattermost",
  dokploy_vault_provider: "vault",
  dokploy_ssh_key: "ssh",
};

/** A lucide glyph for each type without a brand. */
const GLYPHS: Readonly<Record<string, LucideIcon>> = {
  dokploy_application: AppWindow,
  dokploy_port: EthernetPort,
  dokploy_mount: HardDrive,
  dokploy_redirect: Signpost,
  dokploy_security: ShieldCheck,
  dokploy_patch: FileDiff,
  dokploy_environment_variables: Variable,
  dokploy_schedule: CalendarClock,
  dokploy_preview_deployment: Eye,
  dokploy_domain: Globe,
  dokploy_environment: GitBranch,
  dokploy_tag: Tag,
  dokploy_volume_backup: Archive,
  dokploy_web_server_backup: ServerCog,
  dokploy_server: Server,
  dokploy_network: Network,
  dokploy_certificate: FileBadge,
  dokploy_registry: Container,
  dokploy_web_server_settings: Settings2,
  dokploy_organization: Building2,
  dokploy_organization_sign_in_requirement: LogIn,
  dokploy_user: User,
  dokploy_user_permissions: UserCog,
  dokploy_api_key: KeyRound,
  dokploy_ai: Sparkles,
  dokploy_telemetry_provider: Activity,
  dokploy_custom_notification: Webhook,
  dokploy_telegram_notification: Send,
  dokploy_ntfy_notification: BellRing,
  dokploy_resend_notification: Mail,
  dokploy_teams_notification: MessageSquare,
};

/** The tile hue of each category. */
const HUES: Readonly<Record<Category, string>> = {
  Services: "tile-services",
  "Service settings": "tile-settings",
  Projects: "tile-project",
  Backups: "tile-backup",
  Notifications: "tile-notify",
  "Git providers": "tile-github",
  Infrastructure: "tile-infra",
  Organization: "tile-org",
  Integrations: "tile-integrations",
};

/** The mark of a resource type: the element tile, the brand logo, or a glyph in the hue of its category. */
export function ResourceIcon({
  type,
  category,
  size = "md",
}: {
  type: string;
  category: Category;
  size?: keyof typeof TILE_SIZES;
}) {
  const tile = TILES[type];
  if (tile !== undefined) return <ElementTile kind={tile} size={size} />;
  const tech = TECH[type];
  const Glyph = GLYPHS[type] ?? Bell;
  return (
    <span
      aria-hidden="true"
      data-type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center select-none",
        tech === undefined ? cn("tile", HUES[category]) : "border bg-card",
        TILE_SIZES[size].box,
      )}
    >
      {tech === undefined ? (
        <Glyph aria-hidden="true" className={TILE_SIZES[size].icon} strokeWidth={1.75} />
      ) : (
        <TechIcon name={tech} className={TILE_SIZES[size].icon} />
      )}
    </span>
  );
}
