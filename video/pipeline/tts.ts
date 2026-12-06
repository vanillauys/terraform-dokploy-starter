/**
 * The xAI text-to-speech provider. This file is the only code that knows the xAI API.
 * Docs: https://docs.x.ai/developers/model-capabilities/audio/text-to-speech
 */
import { z } from "zod";

const API = "https://api.x.ai/v1";

export interface SpeechRequest {
  text: string;
  voiceId: string;
  language: string;
  speed: number;
  replace: Record<string, string>;
}

/** The JSON envelope that `with_timestamps: true` gives. */
const TimedSpeech = z.object({
  audio: z.string(),
  content_type: z.string(),
  duration: z.number(),
  audio_timestamps: z.object({
    graph_chars: z.array(z.string()),
    graph_times: z.array(z.tuple([z.number(), z.number()])),
  }),
});

export interface Speech {
  /** The decoded MP3 bytes. */
  audio: Uint8Array;
  durationSec: number;
  /** One entry for each character of the spoken text, with its start and end in seconds. */
  chars: { char: string; start: number; end: number }[];
}

const VoiceList = z.object({
  voices: z.array(z.object({ voice_id: z.string(), name: z.string().optional() }).loose()),
});

function apiKey(): string {
  const key = process.env.XAI_API_KEY;
  if (!key) {
    throw new Error(
      "XAI_API_KEY is not set. Run `op run --env-file=.env.tpl -- bun run voice`, or use --silent.",
    );
  }
  return key;
}

async function failure(response: Response): Promise<Error> {
  return new Error(`xAI TTS error ${response.status}: ${await response.text()}`);
}

/** Calls `POST /v1/tts` with timestamps and gives the audio and the character timings. */
export async function synthesize(request: SpeechRequest): Promise<Speech> {
  const response = await fetch(`${API}/tts`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: request.text,
      voice_id: request.voiceId,
      language: request.language,
      speed: request.speed,
      output_format: { codec: "mp3", sample_rate: 44100, bit_rate: 192000 },
      with_timestamps: true,
      ...(Object.keys(request.replace).length > 0 ? { replace: request.replace } : {}),
    }),
  });
  if (!response.ok) throw await failure(response);
  const payload = TimedSpeech.parse(await response.json());
  const { graph_chars, graph_times } = payload.audio_timestamps;
  return {
    audio: Buffer.from(payload.audio, "base64"),
    durationSec: payload.duration,
    chars: graph_chars.map((char, i) => {
      const [start, end] = graph_times[i] ?? [payload.duration, payload.duration];
      return { char, start, end };
    }),
  };
}

/** Calls `GET /v1/tts/voices` and gives the built-in voice ids. */
export async function listVoices(): Promise<string[]> {
  const response = await fetch(`${API}/tts/voices`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
  });
  if (!response.ok) throw await failure(response);
  return VoiceList.parse(await response.json()).voices.map((v) => v.voice_id);
}
