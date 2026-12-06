import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { z } from "zod";

import {
  Application,
  Compose,
  Config,
  Database,
  DEFAULT_CONFIG,
  DiscordNotification,
  EmailNotification,
  SlackNotification,
} from "@/lib/config";

/** The search params of the configurer route. The `c` param holds the non-default part of the config. */
export const SearchParams = z.object({
  c: z.string().max(20000).optional().catch(undefined),
});
export type SearchParams = z.infer<typeof SearchParams>;

/** The prefix marks the encoding version. It also stops the router from reading the value as JSON. */
const PREFIX = "1.";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Gives the JSON form of a typed value, with the rules of `JSON.stringify`, without a text round trip. */
function toJson(value: unknown): Json | undefined {
  if (value === null || typeof value === "boolean" || typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (Array.isArray(value)) return value.map((item) => toJson(item) ?? null);
  if (typeof value !== "object") return undefined;
  const out: { [key: string]: Json } = {};
  for (const [k, v] of Object.entries(value)) {
    const json = toJson(v);
    if (json !== undefined) out[k] = json;
  }
  return out;
}

const DEFAULT_JSON = toJson(DEFAULT_CONFIG);
const APPLICATION = toJson(Application.parse({}));
const COMPOSE = toJson(Compose.parse({}));
const DATABASE = toJson(Database.parse({}));
const DISCORD = toJson(DiscordNotification.parse({ type: "discord" }));
const SLACK = toJson(SlackNotification.parse({ type: "slack" }));
const EMAIL = toJson(EmailNotification.parse({ type: "email" }));

const ITEM_DEFAULTS: Record<string, (item: Json) => Json | undefined> = {
  applications: () => APPLICATION,
  composes: () => COMPOSE,
  databases: () => DATABASE,
  notifications: (item) => {
    const type = isObject(item) ? item.type : undefined;
    if (type === "slack") return SLACK;
    if (type === "email") return EMAIL;
    return DISCORD;
  },
};

function isObject(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function same(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((item, i) => same(item, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && same(a[k], b[k]));
}

/**
 * Removes each value that is equal to its default. Config.parse puts the removed values back.
 * A `type` key stays, because a discriminated union needs it.
 */
function prune(value: Json, fallback: Json | undefined, key = ""): Json | undefined {
  if (Array.isArray(value)) {
    if (same(value, fallback)) return undefined;
    const itemDefault = ITEM_DEFAULTS[key];
    return value.map((item) => prune(item, itemDefault?.(item)) ?? {});
  }
  if (!isObject(value)) return same(value, fallback) ? undefined : value;
  const base = isObject(fallback) && fallback.type === value.type ? fallback : undefined;
  const out: { [key: string]: Json } = {};
  for (const [k, v] of Object.entries(value)) {
    if (k === "type") {
      out[k] = v;
      continue;
    }
    const pruned = prune(v, base?.[k], k);
    if (pruned === undefined) continue;
    if (isObject(pruned) && Object.keys(pruned).length === 0 && isObject(base?.[k])) continue;
    out[k] = pruned;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}

/** Returns the `c` search value of a config, or undefined for the default config. */
export function encodeConfig(config: Config): string | undefined {
  const json = toJson(config);
  const pruned = json === undefined ? undefined : prune(json, DEFAULT_JSON);
  if (pruned === undefined || (isObject(pruned) && Object.keys(pruned).length === 0)) {
    return undefined;
  }
  return PREFIX + toBase64Url(deflateSync(strToU8(JSON.stringify(pruned)), { level: 9 }));
}

/** Reads a `c` search value. A missing, damaged, or unknown value gives the default config. */
export function decodeConfig(value: string | undefined): Config {
  if (value === undefined || !value.startsWith(PREFIX)) return DEFAULT_CONFIG;
  try {
    const json: unknown = JSON.parse(
      strFromU8(inflateSync(fromBase64Url(value.slice(PREFIX.length)))),
    );
    return Config.parse(json);
  } catch {
    return DEFAULT_CONFIG;
  }
}
