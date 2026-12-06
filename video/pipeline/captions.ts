import type { z } from "zod";

import type { Caption } from "../timeline";

type CaptionT = z.infer<typeof Caption>;

/** An inline tag such as `[pause]`, or a wrapping tag such as `<whisper>` or `</whisper>`. */
const TAG = /\[[a-z-]+\]|<\/?[a-z-]+>/gi;

/** The narration as the captions show it: no speech tags, one space between words. */
export function stripTags(text: string): string {
  return text.replace(TAG, " ").replace(/\s+/g, " ").trim();
}

function words(text: string): string[] {
  return stripTags(text).split(" ").filter(Boolean);
}

function caption(text: string, index: number, startSec: number, endSec: number): CaptionT {
  const startMs = Math.round(startSec * 1000);
  const endMs = Math.round(endSec * 1000);
  return {
    // `createTikTokStyleCaptions` needs the space before each word.
    text: index === 0 ? text : ` ${text}`,
    startMs,
    endMs,
    timestampMs: Math.round((startMs + endMs) / 2),
    confidence: null,
  };
}

/**
 * Word captions from the character timings of the xAI API. The timings follow the spoken text,
 * which includes the speech tags, so the function skips each character of a tag.
 *
 * The caption text comes from the narration. If a `replace` map changes the number of spoken
 * words, each narration word takes the timing of the spoken word at the same relative position.
 */
export function captionsFromChars(
  narration: string,
  chars: { char: string; start: number; end: number }[],
): CaptionT[] {
  const joined = chars.map((c) => c.char).join("");
  const offsets: number[] = [];
  let offset = 0;
  for (const c of chars) {
    offsets.push(offset);
    offset += c.char.length;
  }
  const inTag = Array.from({ length: joined.length }, () => false);
  for (const match of joined.matchAll(TAG)) {
    for (let i = match.index; i < match.index + match[0].length; i++) inTag[i] = true;
  }

  const spoken: { start: number; end: number }[] = [];
  let current: { start: number; end: number } | undefined;
  chars.forEach((c, i) => {
    const breaks = inTag[offsets[i] ?? 0] === true || /^\s*$/.test(c.char);
    if (breaks) {
      if (current) spoken.push(current);
      current = undefined;
      return;
    }
    if (current) current.end = c.end;
    else current = { start: c.start, end: c.end };
  });
  if (current) spoken.push(current);

  const shown = words(narration);
  if (spoken.length === 0) throw new Error("The TTS response has no spoken words.");
  return shown.map((word, i) => {
    const at =
      spoken.length === shown.length
        ? i
        : Math.min(spoken.length - 1, Math.floor((i * spoken.length) / shown.length));
    const timing = spoken[at] ?? { start: 0, end: 0 };
    return caption(word, i, timing.start, timing.end);
  });
}

/** Words for each minute in silent mode. */
const WORDS_PER_MINUTE = 150;
/** The silence after the last word of a silent scene, in seconds. */
const TAIL_SEC = 0.6;

/** Silent mode: a duration from the word count, and captions at an even pace. */
export function silentVoice(narration: string): { durationSec: number; captions: CaptionT[] } {
  const shown = words(narration);
  const speechSec = Math.max(2, (shown.length / WORDS_PER_MINUTE) * 60);
  const step = speechSec / Math.max(1, shown.length);
  return {
    durationSec: speechSec + TAIL_SEC,
    captions: shown.map((word, i) => caption(word, i, i * step, (i + 1) * step)),
  };
}
