import { expect, test } from "bun:test";

import { captionsFromChars, silentVoice, stripTags } from "./captions";

/** Gives one timed entry for each character, 0.1 s each, as the xAI timestamps do. */
function timed(text: string) {
  return [...text].map((char, i) => ({ char, start: i / 10, end: (i + 1) / 10 }));
}

test("stripTags removes inline and wrapping speech tags", () => {
  expect(stripTags("Run it, and [pause] boom. <whisper>Live.</whisper>")).toBe(
    "Run it, and boom. Live.",
  );
});

test("captionsFromChars gives one caption per word, with a space before each later word", () => {
  const captions = captionsFromChars("Hello world.", timed("Hello world."));
  expect(captions.map((c) => [c.text, c.startMs, c.endMs])).toEqual([
    ["Hello", 0, 500],
    [" world.", 600, 1200],
  ]);
});

test("captionsFromChars skips the characters of a speech tag", () => {
  const text = "and [pause] boom.";
  const captions = captionsFromChars(text, timed(text));
  expect(captions.map((c) => [c.text, c.startMs])).toEqual([
    ["and", 0],
    [" boom.", 1200],
  ]);
});

test("captionsFromChars keeps the narration words when a replacement changes the word count", () => {
  const captions = captionsFromChars("Use Dokploy now.", timed("Use Dock ploy now."));
  expect(captions.map((c) => c.text)).toEqual(["Use", " Dokploy", " now."]);
});

test("silentVoice paces the words at 150 words per minute", () => {
  const voice = silentVoice("one two three four five six seven eight nine ten");
  expect(voice.captions).toHaveLength(10);
  expect(voice.durationSec).toBeCloseTo(4.6);
});
