import { z } from "zod";

import { DOMAIN_IDS } from "@/lib/domains";

/** The localStorage key of the layout state. The share link does not hold this state. */
export const UI_STATE_KEY = "dokploy-starter:ui";

/** The width limits of the side column in Preview mode, in CSS pixels. */
export const SIDE_WIDTH = { min: 360, max: 960, default: 560, step: 32 } as const;

export const UiState = z
  .object({
    /** The main area: the builder (`ui`) or the full code view (`code`). */
    mode: z.enum(["ui", "code"]).catch("ui"),
    /** The side column: the file list (`files`) or the live code of one file (`preview`). */
    side: z.enum(["files", "preview"]).catch("preview"),
    width: z.number().int().min(SIDE_WIDTH.min).max(SIDE_WIDTH.max).catch(SIDE_WIDTH.default),
    domain: z.enum(DOMAIN_IDS).catch("project"),
    file: z.string().max(64).catch("project.tf"),
    /** True when the user picked the file by hand. Else the file follows the open part. */
    pinned: z.boolean().catch(false),
  })
  .catch({
    mode: "ui",
    side: "preview",
    width: SIDE_WIDTH.default,
    domain: "project",
    file: "project.tf",
    pinned: false,
  });
export type UiState = z.infer<typeof UiState>;

function parseJson(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Reads the layout state. A missing or damaged value gives the default state. */
export function readUiState(storage: Pick<Storage, "getItem"> = localStorage): UiState {
  return UiState.parse(parseJson(storage.getItem(UI_STATE_KEY)));
}

export function writeUiState(state: UiState, storage: Pick<Storage, "setItem"> = localStorage) {
  storage.setItem(UI_STATE_KEY, JSON.stringify(state));
}
