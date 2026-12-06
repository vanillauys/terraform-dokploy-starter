# Promo video

This folder makes the promo video of Dokploy Starter. It is a separate Bun project. The app does not use its packages, and the app build does not read this folder.

The pipeline has one source of truth, `script.ts`, and one command, `bun run all`.

## The story

The video tells a story in five parts:

1. The problem: you set up the same Dokploy stack by hand, again (motion graphics).
2. The turn: the `vanillauys/dokploy` Terraform provider, and the question "But who writes the Terraform?" (motion graphics).
3. The solution: screen recordings of the app. You pick a preset, edit a field, add a resource, and download the zip.
4. The result: an animated `terraform apply` with the real resource addresses of the recorded config. The last line lands on the word "boom".
5. The call to action: the URL, the repository, and the provider.

## The outputs

| Command                   | File               | Size                            | Audio     |
| ------------------------- | ------------------ | ------------------------------- | --------- |
| `bun run render`          | `out/main.mp4`     | 1920x1080, 30 fps               | Narration |
| `bun run render:vertical` | `out/vertical.mp4` | 1080x1920, 30 fps               | Narration |
| `bun run render:teaser`   | `out/teaser.mp4`   | 1920x1080, 30 fps, 12 s or less | None      |
| `bun run render:gif`      | `out/teaser.gif`   | 960x540, 15 fps                 | None      |

## Before you start

You need these items:

- Bun.
- A local Chrome. On NixOS, the browsers that Playwright and Remotion download do not run.
- The 1Password CLI (`op`) with access to the `wihan_dev` vault, for the narration.

Do these steps once:

1. Install the packages of the app. Run `bun install` in the repository root.
2. Install the packages of the video. Run `bun install` in `video/`.
3. Set the path of Chrome. On NixOS, run this command:

   ```sh
   export PLAYWRIGHT_CHROME_PATH=/run/current-system/sw/bin/google-chrome-stable
   ```

   The recorder uses `PLAYWRIGHT_CHROME_PATH`. Remotion uses `REMOTION_CHROME_PATH`, or `PLAYWRIGHT_CHROME_PATH` if `REMOTION_CHROME_PATH` is not set.

You do not need a system FFmpeg. The recorder uses the FFmpeg that Remotion supplies (`bunx remotion ffmpeg`).

## Make the video

Run all commands in `video/`.

To make all outputs with narration, run this command:

```sh
op run --env-file=.env.tpl -- bun run all
```

To make all outputs without the xAI API, run this command:

```sh
bun run all:silent
```

The steps of `bun run all` are:

1. `bun run voice`: makes the narration and the captions. See [The voice step](#the-voice-step).
2. `bun run record`: builds the app, serves `dist/` on a free local port, and records each recording scene. See [The record step](#the-record-step).
3. `bun run render`, `bun run render:vertical`, and `bun run render:teaser`: render the outputs to `out/`.

To preview the compositions in a browser, run `bun run studio`.

## The script

`script.ts` holds the scenes in order. Zod validates it when a step loads it. Each scene has these fields:

- `id`: a short name. The audio and the recordings use it.
- `type`: the visual. Use one of `problem`, `turn`, `recording`, `result`, or `cta`.
- `narration`: the spoken text. It can hold Grok speech tags, for example `[pause]`. The captions do not show the tags.
- `title`: the label at the top of a recording scene.
- `captions`: set it to `false` to hide the captions of the scene.
- `recording`: for a `recording` scene, the name of an action sequence in `pipeline/recordings.ts`.
- `zoom`: for a `recording` scene, the largest zoom toward the cursor. The default is 1.12.
- `question`: for the `turn` scene, the question at the end.
- `beatWord`: for the `result` scene, the narration word where `Apply complete!` shows.

The `voice` object sets the voice id (default `ara`), the language, the speed, and the pronunciation replacements. To try a different voice for one run, set `VIDEO_VOICE`, for example `VIDEO_VOICE=eve`.

## The voice step

`bun run voice` sends each narration to `POST https://api.x.ai/v1/tts` with `with_timestamps: true`. It saves the MP3 file and the character timings in `public/voice/`.

- The file name is a hash of the text, the voice, the language, the speed, and the replacements. If a scene does not change, the step does not call the API again.
- The step reads the key from the `XAI_API_KEY` environment variable only. `.env.tpl` holds a 1Password reference, not the key. Do not write the key to a file.
- The captions come from the character timings. The step skips the characters of the speech tags and makes one caption for each word.
- If a `replace` entry changes the number of spoken words, each narration word takes the timing of the spoken word at the same relative position.
- `pipeline/tts.ts` is the only file that knows the xAI API. To use a different provider, change that file.

The `--silent` option (`bun run voice:silent`) does not call the API. It gives each scene a duration from its word count, at 150 words per minute. It times the captions at an even pace. The videos then have no audio.

To hear four voices, run this command. It writes `out/voices/<voice>.mp3`:

```sh
op run --env-file=.env.tpl -- bun run voice:samples
```

To list all voices, call `GET https://api.x.ai/v1/tts/voices`.

## The record step

`bun run record` records each `recording` scene. It does these steps:

1. It runs `bun run build` in the repository root. Add `--no-build` to use the current `dist/`.
2. It serves `dist/` on `127.0.0.1` with a free port.
3. It opens Chrome with a 1440x810 viewport and a device scale factor of 4/3. The frames are 1920x1080. The theme is dark.
4. For each scene, it runs the action sequence two times:
   - A dry run measures the time of the actions.
   - The real run spreads the free time over the `beat()` pauses, so that the recording is about as long as the narration.
5. It captures the frames with the Chrome DevTools screencast. Then FFmpeg encodes them to `public/recordings/<id>.mp4`.

The recordings show a cursor with smooth moves, a ripple on each click, and a keycap for each shortcut key. The typing has a varied, human delay. A seeded random generator makes each run the same.

Each scene starts at the URL where the previous scene stopped. The config grows from scene to scene.

The `download` scene downloads the zip. The step reads the `resource` blocks of the zip and writes `public/recordings/apply.json`. The `result` scene uses these addresses, so the resource count of the terminal agrees with the recorded config.

## The compositions

`calculateMetadata` reads `public/timeline.json` and the recording files. It measures the real length of each audio and video file with Mediabunny. A scene lasts as long as its narration plus 0.6 s, or as long as its recording, whichever is longer.

The files of the compositions:

- `src/Root.tsx`: the `main`, `vertical`, and `teaser` compositions.
- `src/Video.tsx`: the scene order, the fades, the audio, and the teaser.
- `src/scenes/`: one file for each scene type.
- `src/components.tsx`: the backdrop, the window frame, the "Tf" mark, and the word captions.
- `src/brand.ts`: the colors and the fonts of the dark theme of the app.

The recording scenes zoom toward a smooth cursor position. The vertical cut crops the recording around the cursor.

## Generated files

Git ignores these folders and files. Run `bun run all` to make them again.

- `out/`
- `public/voice/`
- `public/recordings/`
- `public/timeline.json`
- `.cache/`
- `.env`

## Checks

- `bun run check`: type-checks the project.
- `bun run test`: tests the caption builder.

## License

Remotion needs a company license for some companies. This project uses the free license, so the render passes `--license-key=free-license`.
