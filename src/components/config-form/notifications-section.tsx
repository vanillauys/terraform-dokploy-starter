import { memo, useCallback } from "react";

import { ElementTile, TILES } from "@/components/element-tile";
import { Button } from "@/components/ui/button";
import {
  DiscordNotification,
  EmailNotification,
  type Notification,
  type NotificationEvents,
  SlackNotification,
} from "@/lib/config";
import { type ListOp, reindexPreset } from "@/lib/resources/reindex";

import { ExtraSettings } from "./extra-settings";
import { ListField, NumberField, SwitchField, TextField } from "./fields";
import {
  EmptyState,
  FormSection,
  ItemCard,
  type ItemActions,
  MAX_ITEMS,
  withArticle,
} from "./form-section";
import { type Update, useListActions } from "./list";
import { FORMAT } from "./messages";

const NAME = DiscordNotification.shape.name.unwrap().unwrap();
const CHANNEL = SlackNotification.shape.channel.unwrap().unwrap();
const SMTP_SERVER = EmailNotification.shape.smtpServer.unwrap().unwrap();
const SMTP_PORT = EmailNotification.shape.smtpPort.unwrap().unwrap();
const USERNAME = EmailNotification.shape.username.unwrap().unwrap();
const FROM = EmailNotification.shape.fromAddress.unwrap();
const TO = EmailNotification.shape.toAddresses.unwrap().element;

const EVENTS: [keyof NotificationEvents, string, string][] = [
  ["appDeploy", "Deploys", "app_deploy"],
  ["appBuildError", "Build errors", "app_build_error"],
  ["databaseBackup", "Database backups", "database_backup"],
  ["volumeBackup", "Volume backups", "volume_backup"],
  ["dokployBackup", "Dokploy backups", "dokploy_backup"],
  ["dokployRestart", "Dokploy restarts", "dokploy_restart"],
  ["dockerCleanup", "Docker cleanups", "docker_cleanup"],
  ["serverThreshold", "Server thresholds", "server_threshold"],
];

const TYPES: Notification["type"][] = ["discord", "slack", "email"];

function create(type: Notification["type"]): Notification {
  if (type === "slack") return SlackNotification.parse({ type });
  if (type === "email") return EmailNotification.parse({ type });
  return DiscordNotification.parse({ type });
}

export const NotificationsSection = memo(function NotificationsSection({
  items,
  update,
}: {
  items: Notification[];
  update: Update;
}) {
  const set = useCallback(
    (notifications: Notification[], op: ListOp) =>
      update((c) => reindexPreset({ ...c, notifications }, "notification", op)),
    [update],
  );
  const setItem = useCallback(
    (i: number, n: Notification) =>
      update((c) => ({
        ...c,
        notifications: c.notifications.map((old, j) => (j === i ? n : old)),
      })),
    [update],
  );
  const list = useListActions({
    items,
    set,
    prefix: "notifications",
    kind: "notification",
    nameOf: (n) => n.name,
    rename: (n, name) => ({ ...n, name }),
    addButtonId: "notifications-add-discord",
  });
  const addButtons = TYPES.map((type) => (
    <Button
      key={type}
      id={`notifications-add-${type}`}
      variant="outline"
      size="sm"
      disabled={list.full}
      onClick={() => list.add(create(type))}
      data-testid={`notifications-add-${type}`}
      aria-label={`Add ${withArticle(TILES[type].name)} notification`}
    >
      <ElementTile kind={type} size="sm" />
      {TILES[type].name}
    </Button>
  ));

  return (
    <FormSection
      id="notifications"
      index={5}
      title="Notifications"
      summary={
        items.length === 0
          ? "Messages when a deploy, a build, or a backup runs."
          : `${items.length} of ${MAX_ITEMS}. Each webhook or password is a sensitive variable.`
      }
      actions={items.length > 0 ? addButtons : undefined}
    >
      {items.length === 0 ? (
        <EmptyState actions={addButtons}>
          Dokploy can tell your team about deploys, failed builds, and backups. Pick a channel. The
          webhook URL or the SMTP password becomes a sensitive variable.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Notifications">
          {items.map((n, i) => (
            <NotificationItem
              // oxlint-disable-next-line react/no-array-index-key -- The items have no id. The position is the identity.
              key={i}
              n={n}
              index={i}
              count={items.length}
              canDuplicate={!list.full}
              defaultOpen={i === list.added || items.length === 1}
              actions={list.actions}
              onChange={setItem}
            />
          ))}
        </ul>
      )}
    </FormSection>
  );
});

const NotificationItem = memo(function NotificationItem({
  n,
  index,
  count,
  canDuplicate,
  defaultOpen,
  actions,
  onChange,
}: {
  n: Notification;
  index: number;
  count: number;
  canDuplicate: boolean;
  defaultOpen: boolean;
  actions: ItemActions;
  onChange: (index: number, n: Notification) => void;
}) {
  const id = `notifications-${index}`;
  const resource = `dokploy_${n.type}_notification`;
  const on = EVENTS.filter(([key]) => n.events[key]).length;
  return (
    <ItemCard
      id={id}
      tile={n.type}
      title={n.name}
      meta={`${TILES[n.type].name} · ${on} of ${EVENTS.length} events`}
      kind="notification"
      index={index}
      count={count}
      canDuplicate={canDuplicate}
      defaultOpen={defaultOpen}
      actions={actions}
    >
      <TextField
        id={`${id}-name`}
        label="Name"
        value={n.name}
        onChange={(name) => onChange(index, { ...n, name })}
        schema={NAME}
        format={FORMAT.name}
        help={[resource, "name"]}
      />
      {n.type === "slack" && (
        <TextField
          id={`${id}-channel`}
          label="Channel"
          value={n.channel}
          onChange={(channel) => onChange(index, { ...n, channel })}
          schema={CHANNEL}
          format={FORMAT.oneLine}
          help={[resource, "channel"]}
        />
      )}
      {n.type === "email" && (
        <>
          <TextField
            id={`${id}-smtp-server`}
            label="SMTP server"
            value={n.smtpServer}
            onChange={(smtpServer) => onChange(index, { ...n, smtpServer })}
            schema={SMTP_SERVER}
            format={FORMAT.host}
            help={[resource, "smtp_server"]}
          />
          <NumberField
            id={`${id}-smtp-port`}
            label="SMTP port"
            value={n.smtpPort}
            onChange={(smtpPort) => onChange(index, { ...n, smtpPort })}
            schema={SMTP_PORT}
            help={[resource, "smtp_port"]}
          />
          <TextField
            id={`${id}-username`}
            label="SMTP user"
            value={n.username}
            onChange={(username) => onChange(index, { ...n, username })}
            schema={USERNAME}
            format={FORMAT.oneLine}
            help={[resource, "username"]}
          />
          <TextField
            id={`${id}-from-address`}
            label="From address"
            value={n.fromAddress}
            inputMode="email"
            onChange={(fromAddress) => onChange(index, { ...n, fromAddress })}
            schema={FROM}
            format={FORMAT.email}
            help={[resource, "from_address"]}
          />
          <div className="sm:col-span-2">
            <ListField
              id={`${id}-to-addresses`}
              label="To addresses"
              value={n.toAddresses}
              inputMode="email"
              onChange={(toAddresses) => onChange(index, { ...n, toAddresses })}
              schema={TO}
              format={FORMAT.email}
              max={MAX_ITEMS}
              help={[resource, "to_addresses"]}
              description="Separate the addresses with commas."
            />
          </div>
        </>
      )}
      <fieldset className="flex flex-col gap-3 sm:col-span-2">
        <legend className="mb-2 text-sm font-medium">Send a message for</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {EVENTS.map(([key, label, attribute]) => (
            <SwitchField
              key={key}
              id={`${id}-event-${attribute.replaceAll("_", "-")}`}
              label={label}
              checked={n.events[key]}
              onChange={(value) => onChange(index, { ...n, events: { ...n.events, [key]: value } })}
              help={[resource, attribute]}
            />
          ))}
        </div>
      </fieldset>
      <ExtraSettings
        id={`${id}-extra`}
        owner={`preset:notification:${index}`}
        type={resource}
        preset="notification"
        value={n.extra}
        update={(change) => onChange(index, { ...n, extra: change(n.extra) })}
      />
    </ItemCard>
  );
});
