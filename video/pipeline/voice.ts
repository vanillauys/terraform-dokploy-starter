/**
 * `bun run voice [--silent]`: makes the narration audio and the word captions of each scene, and
 * writes `public/timeline.json`.
 *
 * `bun run voice --samples eve,ara,rex,leo`: speaks the sample text with each voice, to
 * `out/voices/<voice>.mp3`.
 *
 * The audio files are named by a hash of the request, so an unchanged scene does not call the API.
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir } from "node:fs/promises";
import { parseArgs } from "node:util";

import { script } from "../script";
import { type Timeline, Voice } from "../timeline";
import { captionsFromChars, silentVoice } from "./captions";
import { CACHE_DIR, OUT_DIR, TIMELINE_FILE, VOICE_DIR } from "./paths";
import { type SpeechRequest, synthesize } from "./tts";

const { values } = parseArgs({
  options: {
    silent: { type: "boolean", default: false },
    samples: { type: "string" },
  },
});

function hashOf(request: SpeechRequest): string {
  const key = JSON.stringify({ provider: "xai-tts-1", ...request });
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}

/** Speaks the text, or reads the earlier result for the same request. */
async function speak(
  request: SpeechRequest,
  dir: string,
): Promise<{ file: string; meta: string; cached: boolean; hash: string }> {
  const hash = hashOf(request);
  const file = `${dir}/${hash}.mp3`;
  const meta = `${dir}/${hash}.json`;
  if ((await Bun.file(meta).exists()) && (await Bun.file(file).exists())) {
    return { file, meta, cached: true, hash };
  }
  const speech = await synthesize(request);
  await Bun.write(file, speech.audio);
  await Bun.write(meta, JSON.stringify({ durationSec: speech.durationSec, chars: speech.chars }));
  return { file, meta, cached: false, hash };
}

const base = {
  voiceId: script.voice.voiceId,
  language: script.voice.language,
  speed: script.voice.speed,
  replace: script.voice.replace,
};

if (values.samples !== undefined) {
  const voices = values.samples.split(",").filter(Boolean);
  await mkdir(`${OUT_DIR}/voices`, { recursive: true });
  await mkdir(`${CACHE_DIR}/samples`, { recursive: true });
  for (const voiceId of voices) {
    const result = await speak({ ...base, voiceId, text: script.sample }, `${CACHE_DIR}/samples`);
    await copyFile(result.file, `${OUT_DIR}/voices/${voiceId}.mp3`);
    console.log(`${voiceId}: ${result.cached ? "cached" : "generated"}`);
  }
  console.log(`Wrote the samples to ${OUT_DIR}/voices/`);
  process.exit(0);
}

await mkdir(VOICE_DIR, { recursive: true });
const scenes: Timeline["scenes"] = [];
for (const scene of script.scenes) {
  if (values.silent) {
    scenes.push({ scene, voice: { audio: null, ...silentVoice(scene.narration) } });
    continue;
  }
  const result = await speak({ ...base, text: scene.narration }, VOICE_DIR);
  const speech: { durationSec: number; chars: { char: string; start: number; end: number }[] } =
    await Bun.file(result.meta).json();
  const voice = Voice.parse({
    audio: `voice/${result.hash}.mp3`,
    durationSec: speech.durationSec,
    captions: captionsFromChars(scene.narration, speech.chars),
  });
  scenes.push({ scene, voice });
  console.log(
    `${scene.id}: ${voice.durationSec.toFixed(2)} s (${result.cached ? "cached" : "generated"})`,
  );
}

const timeline: Timeline = {
  mode: values.silent ? "silent" : "voice",
  voiceId: values.silent ? "none" : script.voice.voiceId,
  scenes,
};
await Bun.write(TIMELINE_FILE, `${JSON.stringify(timeline, null, 2)}\n`);
const total = scenes.reduce((sum, s) => sum + s.voice.durationSec, 0);
console.log(`Wrote ${TIMELINE_FILE}: ${scenes.length} scenes, ${total.toFixed(1)} s of narration.`);
