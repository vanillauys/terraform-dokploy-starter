/**
 * Loads the pipeline output from `public/` and measures the real audio and video lengths.
 * `calculateMetadata` of each composition calls `loadVideoData`.
 */
import { ALL_FORMATS, Input, UrlSource } from "mediabunny";
import { staticFile } from "remotion";

import type { Scene } from "../script";
import { ApplyPlan, Recording, Timeline, type Voice } from "../timeline";

export const FPS = 30;
/** The fade between two scenes, in frames. */
export const TRANSITION = 12;
/** The time after the narration of each scene, in seconds. */
const TAIL_SEC = 0.6;
/** The time before the narration of a scene starts, in seconds. */
const LEAD_SEC: Partial<Record<Scene["type"], number>> = { result: 1.2 };

export interface SceneData {
  scene: Scene;
  voice: Voice;
  audio: string | null;
  /** The narration starts after this many frames of the scene. */
  leadFrames: number;
  recording: (Recording & { src: string }) | null;
  durationInFrames: number;
}

export interface VideoData {
  mode: Timeline["mode"];
  scenes: SceneData[];
  plan: ApplyPlan | null;
}

async function json(path: string): Promise<unknown> {
  const response = await fetch(staticFile(path));
  if (!response.ok) {
    throw new Error(`public/${path} is missing. Run \`bun run voice\` and \`bun run record\`.`);
  }
  return response.json();
}

async function lengthOf(src: string): Promise<number> {
  using input = new Input({ formats: ALL_FORMATS, source: new UrlSource(src) });
  return await input.computeDuration();
}

export async function loadVideoData(): Promise<VideoData> {
  const timeline = Timeline.parse(await json("timeline.json"));
  const scenes = await Promise.all(
    timeline.scenes.map(async ({ scene, voice }): Promise<SceneData> => {
      const audio = voice.audio === null ? null : staticFile(voice.audio);
      const audioSec = audio === null ? voice.durationSec : await lengthOf(audio);
      const lead = LEAD_SEC[scene.type] ?? 0;
      let recording: SceneData["recording"] = null;
      let videoSec = 0;
      if (scene.type === "recording") {
        const meta = Recording.parse(await json(`recordings/${scene.id}.json`));
        const src = staticFile(meta.video);
        videoSec = await lengthOf(src);
        recording = { ...meta, src };
      }
      const seconds = Math.max(lead + audioSec + TAIL_SEC, videoSec);
      return {
        scene,
        voice,
        audio,
        leadFrames: Math.round(lead * FPS),
        recording,
        durationInFrames: Math.ceil(seconds * FPS) + TRANSITION,
      };
    }),
  );
  const hasResult = scenes.some((s) => s.scene.type === "result");
  const plan = hasResult ? ApplyPlan.parse(await json("recordings/apply.json")) : null;
  return { mode: timeline.mode, scenes, plan };
}

/** The frame of a scene when the first caption word equal to `word` starts, or null. */
export function frameOfWord(voice: Voice, word: string, leadFrames = 0): number | null {
  const want = word.toLowerCase();
  const hit = voice.captions.find(
    (c) =>
      c.text
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "") === want,
  );
  return hit ? leadFrames + Math.round((hit.startMs / 1000) * FPS) : null;
}
