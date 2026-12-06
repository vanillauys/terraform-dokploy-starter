/**
 * The single source of truth for the promo video. Each scene gives the narration, the text on the
 * screen, and the visual: a motion-graphics scene or a named Playwright recording.
 *
 * Narration can hold Grok speech tags, for example `[pause]`. The captions do not show them.
 */
import { z } from "zod";

/** The Playwright action sequences in `pipeline/recordings.ts`. */
export const RecordingName = z.enum(["preset", "edit", "resources", "download"]);
export type RecordingName = z.infer<typeof RecordingName>;

const Common = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  narration: z.string().min(1),
  /** The small label at the top of the scene. */
  title: z.string().optional(),
  /** Show the word captions of the narration. */
  captions: z.boolean().default(true),
});

export const Scene = z.discriminatedUnion("type", [
  /** The pain: a checklist of manual steps that grows, and a counter of projects. */
  Common.extend({ type: z.literal("problem") }),
  /** The provider snippet that types itself, then a question. */
  Common.extend({ type: z.literal("turn"), question: z.string() }),
  /** A recording of the app in a browser frame, with zooms toward the cursor. */
  Common.extend({
    type: z.literal("recording"),
    recording: RecordingName,
    /** The largest zoom toward the cursor. 1 is no zoom. */
    zoom: z.number().min(1).max(1.6).default(1.12),
  }),
  /** The animated `terraform apply`, then the live cards. Its beat lands on `beatWord`. */
  Common.extend({ type: z.literal("result"), beatWord: z.string() }),
  /** The call to action. */
  Common.extend({ type: z.literal("cta") }),
]);
export type Scene = z.infer<typeof Scene>;

export const Script = z.object({
  voice: z.object({
    /** A built-in voice id. `GET /v1/tts/voices` lists them. */
    voiceId: z.string().default("ara"),
    language: z.string().default("en"),
    speed: z.number().min(0.7).max(1.5).default(1),
    /** Pronunciation replacements, for example `{ "nginx": "engine X" }`. */
    replace: z.record(z.string(), z.string()).default({}),
  }),
  /** The text for the voice samples (`bun run voice:samples`). */
  sample: z.string(),
  scenes: z.array(Scene).min(1),
});
export type Script = z.infer<typeof Script>;

export const script: Script = Script.parse({
  voice: { voiceId: process.env.VIDEO_VOICE ?? "ara" },
  sample: "A new project. A new client. And you set up the stack again.",
  scenes: [
    {
      id: "problem",
      type: "problem",
      narration:
        "A new project. A new client. And you set up the stack again. Project, environments, app, domain, database, backups, secrets. The same forty clicks, every time.",
    },
    {
      id: "turn",
      type: "turn",
      question: "But who writes the Terraform?",
      narration:
        "There's a better way. The Dokploy Terraform provider turns your server into code. [pause] But who writes the Terraform?",
    },
    {
      id: "preset",
      type: "recording",
      recording: "preset",
      title: "Pick a preset",
      narration:
        "Meet Dokploy Starter. Pick one of ten presets, from an empty project to a full stack, and the files appear at once.",
    },
    {
      id: "edit",
      type: "recording",
      recording: "edit",
      title: "Edit and watch the code",
      narration:
        "Change a few fields, and the code updates as you type. Each changed line lights up.",
    },
    {
      id: "resources",
      type: "recording",
      recording: "resources",
      title: "Add any resource",
      narration:
        "Need more? Press R, and add any of fifty-one resources or forty-seven data sources.",
    },
    {
      id: "download",
      type: "recording",
      recording: "download",
      title: "Download the files",
      narration:
        "Secrets become write-only variables that stay out of the state. Download the zip. It passes terraform validate.",
    },
    {
      id: "result",
      type: "result",
      beatWord: "boom",
      narration:
        "Then run terraform apply, and [pause] boom. Your project, app, database, and domain are live.",
    },
    {
      id: "cta",
      type: "cta",
      narration:
        "Dokploy Starter. Free, open source, and it runs in your browser. Nothing leaves the page. Try it today.",
    },
  ],
});
