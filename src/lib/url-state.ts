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
const Json: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number(),
    z.string(),
    z.array(Json),
    z.record(z.string(), Json),
  ]),
);

const ITEM_DEFAULTS: Record<string, (item: Json) => Json> = {
  applications: () => toJson(Application.parse({})),
  composes: () => toJson(Compose.parse({})),
  databases: () => toJson(Database.parse({})),
  notifications: (item) => {
    const type = isObject(item) ? item.type : undefined;
    if (type === "slack") return toJson(SlackNotification.parse({ type }));
    if (type === "email") return toJson(EmailNotification.parse({ type }));
    return toJson(DiscordNotification.parse({ type: "discord" }));
  },
};

function toJson(value: unknown): Json {
  return Json.parse(JSON.parse(JSON.stringify(value)));
}

function isObject(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function same(a: Json | undefined, b: Json | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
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
  const pruned = prune(toJson(config), toJson(DEFAULT_CONFIG));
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
