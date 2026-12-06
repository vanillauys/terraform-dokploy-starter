/**
 * The data that the pipeline writes to `public/` and that the Remotion compositions read.
 * The pipeline and the compositions share these schemas.
 */
import { z } from "zod";

import { Scene } from "./script";

/** The `Caption` shape of `@remotion/captions`. */
export const Caption = z.object({
  text: z.string(),
  startMs: z.number(),
  endMs: z.number(),
  timestampMs: z.number().nullable(),
  confidence: z.number().nullable(),
});

/** The voice of one scene. `bun run voice` writes it. */
export const Voice = z.object({
  /** The audio file in `public/`, or null in silent mode. */
  audio: z.string().nullable(),
  durationSec: z.number().positive(),
  captions: z.array(Caption),
});
export type Voice = z.infer<typeof Voice>;

/** `public/timeline.json`. */
export const Timeline = z.object({
  mode: z.enum(["voice", "silent"]),
  voiceId: z.string(),
  scenes: z.array(z.object({ scene: Scene, voice: Voice })),
});
export type Timeline = z.infer<typeof Timeline>;

/** A point of the cursor track. `x` and `y` are fractions of the viewport. */
export const CursorPoint = z.object({ t: z.number(), x: z.number(), y: z.number() });
export type CursorPoint = z.infer<typeof CursorPoint>;

/** `public/recordings/<id>.json`. `bun run record` writes it. */
export const Recording = z.object({
  video: z.string(),
  durationSec: z.number().positive(),
  cursor: z.array(CursorPoint),
});
export type Recording = z.infer<typeof Recording>;

/** `public/recordings/apply.json`: the resources of the recorded config, from its zip. */
export const ApplyPlan = z.object({
  /** The `resource` addresses in file order, for example `dokploy_project.main`. */
  resources: z.array(z.string()).min(1),
  /** The project name of the recorded config. */
  project: z.string(),
});
export type ApplyPlan = z.infer<typeof ApplyPlan>;
