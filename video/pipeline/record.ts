/**
 * `bun run record [--no-build]`: builds the app, serves `dist/` on a free local port, and records
 * each recording scene of `public/timeline.json` with Chrome at 1920x1080. Each recording lasts
 * about as long as the narration of its scene.
 *
 * The frames come from the Chrome DevTools screencast as JPEG files, and the bundled FFmpeg of
 * Remotion encodes them to H.264. Playwright's own video recorder gives a blurry picture.
 */
import { mkdir, rm } from "node:fs/promises";
import { parseArgs } from "node:util";

import { strFromU8, unzipSync } from "fflate";
import { type BrowserContext, chromium, type Page } from "playwright-core";

import { type ApplyPlan, type Recording, Timeline } from "../timeline";
import { Director } from "./director";
import { installOverlay } from "./overlay";
import { CACHE_DIR, RECORDINGS_DIR, ROOT_DIR, TIMELINE_FILE, VIDEO_DIR } from "./paths";
import { SEQUENCES, type Sequence } from "./recordings";

/** The CSS viewport. With a device scale factor of 4/3, the frames are 1920x1080. */
const VIEWPORT = { width: 1440, height: 810 };
const SCALE = 4 / 3;
/** The time after the narration that each scene keeps, in seconds. */
const TAIL_SEC = 0.6;
/** The still time before the first action, in milliseconds. */
const LEAD_MS = 300;

const { values } = parseArgs({ options: { "no-build": { type: "boolean", default: false } } });

async function run(cmd: string[], cwd: string): Promise<void> {
  const proc = Bun.spawn(cmd, { cwd, stdout: "inherit", stderr: "inherit" });
  if ((await proc.exited) !== 0) throw new Error(`${cmd.join(" ")} failed`);
}

const timeline = Timeline.parse(await Bun.file(TIMELINE_FILE).json());

if (!values["no-build"]) await run(["bun", "run", "build"], ROOT_DIR);
const dist = `${ROOT_DIR}dist`;
const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  async fetch(request) {
    const path = decodeURIComponent(new URL(request.url).pathname);
    const file = Bun.file(`${dist}${path.endsWith("/") ? `${path}index.html` : path}`);
    if (!path.includes("..") && (await file.exists())) return new Response(file);
    return new Response(Bun.file(`${dist}/index.html`));
  },
});
const origin = `http://127.0.0.1:${server.port}`;
console.log(`Serving ${dist} on ${origin}`);

const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROME_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH }
    : {}),
  headless: true,
});

async function newContext(): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    colorScheme: "dark",
    reducedMotion: "no-preference",
    acceptDownloads: true,
  });
  await context.addInitScript(() => localStorage.setItem("theme", "dark"));
  await context.addInitScript(installOverlay);
  return context;
}

async function openAt(context: BrowserContext, url: string, sequence: Sequence): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${origin}${url}`);
  await page.getByRole("heading", { level: 1, name: "Dokploy Starter" }).waitFor();
  await page.getByTestId("files-pending").waitFor({ state: "detached" });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await sequence.prep?.(page);
  await page.waitForTimeout(400);
  return page;
}

/** Starts the DevTools screencast of a page. The frames list fills as the page changes. */
async function capture(
  context: BrowserContext,
  page: Page,
): Promise<{ frames: { ts: number; data: string }[]; stop: () => Promise<void> }> {
  const cdp = await context.newCDPSession(page);
  const frames: { ts: number; data: string }[] = [];
  cdp.on("Page.screencastFrame", (event) => {
    frames.push({ ts: event.metadata.timestamp ?? Date.now() / 1000, data: event.data });
    void cdp.send("Page.screencastFrameAck", { sessionId: event.sessionId });
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 95,
    maxWidth: VIEWPORT.width * SCALE,
    maxHeight: VIEWPORT.height * SCALE,
  });
  return { frames, stop: () => cdp.send("Page.stopScreencast").then(() => undefined) };
}

/** Reads the `resource` addresses of the downloaded zip, in file order. */
function planOf(zip: Uint8Array): ApplyPlan {
  const files = unzipSync(zip);
  const resources: string[] = [];
  let project = "";
  for (const [name, bytes] of Object.entries(files)) {
    if (!name.endsWith(".tf")) continue;
    const text = strFromU8(bytes);
    for (const m of text.matchAll(/^resource "([^"]+)" "([^"]+)"/gm)) {
      resources.push(`${m[1]}.${m[2]}`);
    }
    const p = /resource "dokploy_project" "[^"]+" \{[^}]*?name\s+=\s+"([^"]+)"/s.exec(text);
    if (p?.[1]) project = p[1];
  }
  return { resources, project };
}

async function encode(
  frames: { ts: number; data: string }[],
  stopTs: number,
  dir: string,
  out: string,
): Promise<void> {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const lines = ["ffconcat version 1.0"];
  for (const [i, frame] of frames.entries()) {
    const name = `f${String(i).padStart(5, "0")}.jpg`;
    await Bun.write(`${dir}/${name}`, Buffer.from(frame.data, "base64"));
    const next = frames[i + 1]?.ts ?? stopTs;
    lines.push(`file '${name}'`, `duration ${(next - frame.ts).toFixed(4)}`);
  }
  // The concat demuxer needs the last file again to keep the duration of the last frame.
  lines.push(`file 'f${String(frames.length - 1).padStart(5, "0")}.jpg'`);
  await Bun.write(`${dir}/list.txt`, `${lines.join("\n")}\n`);
  await run(
    [
      "bunx",
      "remotion",
      "ffmpeg",
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      `${dir}/list.txt`,
      "-fps_mode",
      "cfr",
      "-r",
      "30",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "14",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      out,
    ],
    VIDEO_DIR,
  );
}

await mkdir(RECORDINGS_DIR, { recursive: true });
let url = "/";
try {
  for (const { scene, voice } of timeline.scenes) {
    if (scene.type !== "recording") continue;
    const sequence = SEQUENCES[scene.recording];
    const targetMs = (voice.durationSec + TAIL_SEC) * 1000;

    // A dry run without beats measures the time of the actions.
    const dryContext = await newContext();
    const dryPage = await openAt(dryContext, url, sequence);
    const dry = new Director(dryPage, 0, VIEWPORT);
    await dry.ready();
    // The screencast slows the page, so the dry run captures too and drops the frames.
    const dryCapture = await capture(dryContext, dryPage);
    const dryStart = Date.now();
    await sequence.run(dry, dryPage);
    const actionMs = Date.now() - dryStart;
    await dryCapture.stop();
    await dryContext.close();
    const beatMs = Math.max(120, (targetMs - LEAD_MS - actionMs) / Math.max(1, dry.beats));

    const context = await newContext();
    const page = await openAt(context, url, sequence);
    let zip: Promise<Uint8Array> | undefined;
    page.on("download", (download) => {
      zip = download.path().then((path) => Bun.file(path).bytes());
    });
    const director = new Director(page, beatMs, VIEWPORT);
    await director.ready();

    const clock = Date.now();
    const { frames, stop } = await capture(context, page);
    director.startClock(clock);
    await director.wait(LEAD_MS);
    await sequence.run(director, page);
    await director.wait(targetMs - (Date.now() - clock));
    const stopTs = Date.now() / 1000;
    await stop();
    url = page.url().replace(origin, "");

    const first = frames[0];
    if (!first) throw new Error(`No frames for ${scene.id}`);
    const offset = first.ts - clock / 1000;
    const out = `${RECORDINGS_DIR}/${scene.id}.mp4`;
    await encode(frames, stopTs, `${CACHE_DIR}/frames/${scene.id}`, out);
    const recording: Recording = {
      video: `recordings/${scene.id}.mp4`,
      durationSec: stopTs - first.ts,
      cursor: director.track.map((p) => ({ ...p, t: p.t - offset })).filter((p) => p.t >= 0),
    };
    await Bun.write(`${RECORDINGS_DIR}/${scene.id}.json`, JSON.stringify(recording));
    if (zip) {
      const plan = planOf(await zip);
      const summary = await page.getByTestId("summary-resources").locator("dd").textContent();
      await Bun.write(`${RECORDINGS_DIR}/apply.json`, JSON.stringify(plan, null, 2));
      console.log(
        `apply.json: ${plan.resources.length} resources in the zip (summary strip: ${summary ?? "?"}), project ${plan.project}`,
      );
    }
    await context.close();
    const over = recording.durationSec * 1000 - targetMs;
    console.log(
      `${scene.id}: ${recording.durationSec.toFixed(2)} s, ${frames.length} frames, beat ${Math.round(beatMs)} ms${over > 500 ? ` (longer than the narration by ${(over / 1000).toFixed(1)} s)` : ""}`,
    );
  }
} finally {
  await browser.close();
  await server.stop(true);
}
