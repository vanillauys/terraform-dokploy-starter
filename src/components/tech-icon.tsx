import azuredevops from "devicon/icons/azuredevops/azuredevops-original.svg";
import bitbucket from "devicon/icons/bitbucket/bitbucket-original.svg";
import docker from "devicon/icons/docker/docker-original.svg";
import gitea from "devicon/icons/gitea/gitea-original.svg";
import github from "devicon/icons/github/github-original.svg";
import gitlab from "devicon/icons/gitlab/gitlab-original.svg";
import mariadb from "devicon/icons/mariadb/mariadb-original.svg";
import mattermost from "devicon/icons/mattermost/mattermost-original.svg";
import mongodb from "devicon/icons/mongodb/mongodb-original.svg";
import mysql from "devicon/icons/mysql/mysql-original.svg";
import postgresql from "devicon/icons/postgresql/postgresql-original.svg";
import redis from "devicon/icons/redis/redis-original.svg";
import slack from "devicon/icons/slack/slack-original.svg";
import ssh from "devicon/icons/ssh/ssh-original.svg";
import vault from "devicon/icons/vault/vault-original.svg";

import { cn } from "@/lib/utils";

/** The Devicon marks that the app uses. `mono` marks are dark ink, so dark mode shows them light. */
const ICONS = {
  azuredevops: { src: azuredevops, mono: false },
  bitbucket: { src: bitbucket, mono: false },
  docker: { src: docker, mono: false },
  gitea: { src: gitea, mono: false },
  github: { src: github, mono: true },
  gitlab: { src: gitlab, mono: false },
  mariadb: { src: mariadb, mono: true },
  mattermost: { src: mattermost, mono: true },
  mongodb: { src: mongodb, mono: false },
  mysql: { src: mysql, mono: true },
  postgresql: { src: postgresql, mono: false },
  redis: { src: redis, mono: false },
  slack: { src: slack, mono: false },
  ssh: { src: ssh, mono: true },
  vault: { src: vault, mono: false },
} satisfies Record<string, { src: string; mono: boolean }>;

export type TechName = keyof typeof ICONS;

/**
 * A technology logo from Devicon, served from the app's own files. Without `label`, the icon is
 * decoration and screen readers skip it. Give `label` when the icon is the only name of a control.
 */
export function TechIcon({
  name,
  label,
  className,
}: {
  name: TechName;
  label?: string;
  className?: string;
}) {
  const icon = ICONS[name];
  return (
    <img
      src={icon.src}
      alt={label ?? ""}
      aria-hidden={label === undefined ? true : undefined}
      draggable={false}
      className={cn(
        "shrink-0 select-none",
        icon.mono && "dark:brightness-0 dark:invert",
        className,
      )}
    />
  );
}
