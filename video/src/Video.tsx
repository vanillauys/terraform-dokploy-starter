import { Audio } from "@remotion/media";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Fragment } from "react";
import { AbsoluteFill, Sequence, Series } from "remotion";

import { Backdrop, Captions } from "./components";
import { FPS, TRANSITION, type SceneData, type VideoData } from "./data";
import { Cta } from "./scenes/Cta";
import { Problem } from "./scenes/Problem";
import { Recorded } from "./scenes/Recorded";
import { Result } from "./scenes/Result";
import { Turn } from "./scenes/Turn";

export type Props = { data: VideoData | null };

function Visual({ data, scene, step }: { data: VideoData; scene: SceneData; step: string }) {
  const s = scene.scene;
  switch (s.type) {
    case "problem":
      return <Problem voice={scene.voice} />;
    case "turn":
      return <Turn voice={scene.voice} question={s.question} />;
    case "recording":
      return scene.recording ? (
        <Recorded recording={scene.recording} title={s.title} zoom={s.zoom} step={step} />
      ) : null;
    case "result":
      return data.plan ? (
        <Result
          voice={scene.voice}
          plan={data.plan}
          leadFrames={scene.leadFrames}
          beatWord={s.beatWord}
        />
      ) : null;
    case "cta":
      return <Cta />;
  }
}

/** The full story with narration and captions. The vertical cut uses the same component. */
export function Promo({ data }: Props) {
  if (!data) return <Backdrop />;
  let step = 0;
  return (
    <Backdrop>
      <TransitionSeries>
        {data.scenes.map((scene, i) => {
          if (scene.scene.type === "recording") step += 1;
          const label = String(step).padStart(2, "0");
          return (
            <Fragment key={scene.scene.id}>
              {i > 0 ? (
                <TransitionSeries.Transition
                  presentation={fade()}
                  timing={linearTiming({ durationInFrames: TRANSITION })}
                />
              ) : null}
              <TransitionSeries.Sequence durationInFrames={scene.durationInFrames}>
                <AbsoluteFill>
                  <Visual data={data} scene={scene} step={label} />
                  {scene.scene.captions ? (
                    <Captions voice={scene.voice} leadFrames={scene.leadFrames} />
                  ) : null}
                  {scene.audio ? (
                    <Sequence from={scene.leadFrames} layout="none">
                      <Audio src={scene.audio} />
                    </Sequence>
                  ) : null}
                </AbsoluteFill>
              </TransitionSeries.Sequence>
            </Fragment>
          );
        })}
      </TransitionSeries>
    </Backdrop>
  );
}

export function promoFrames(data: VideoData): number {
  return (
    data.scenes.reduce((sum, s) => sum + s.durationInFrames, 0) -
    TRANSITION * (data.scenes.length - 1)
  );
}

/** The teaser plays each recording at this speed. */
const TEASER_RATE = 3;
const TEASER_CLIP_SEC = 2.4;
const TEASER_END_SEC = 2;

function teaserClips(data: VideoData) {
  return data.scenes.flatMap((scene) =>
    scene.recording
      ? [
          {
            scene,
            frames: Math.ceil(
              Math.min(scene.recording.durationSec / TEASER_RATE, TEASER_CLIP_SEC) * FPS,
            ),
          },
        ]
      : [],
  );
}

export function teaserFrames(data: VideoData): number {
  return teaserClips(data).reduce((sum, c) => sum + c.frames, 0) + TEASER_END_SEC * FPS;
}

/** The silent teaser: the solution part, fast, then the URL. */
export function Teaser({ data }: Props) {
  if (!data) return <Backdrop />;
  return (
    <Backdrop>
      <Series>
        {teaserClips(data).map(({ scene, frames }, i) =>
          scene.recording && scene.scene.type === "recording" ? (
            <Series.Sequence key={scene.scene.id} durationInFrames={frames}>
              <Recorded
                recording={scene.recording}
                title={scene.scene.title}
                zoom={scene.scene.zoom}
                step={String(i + 1).padStart(2, "0")}
                playbackRate={TEASER_RATE}
              />
            </Series.Sequence>
          ) : null,
        )}
        <Series.Sequence durationInFrames={TEASER_END_SEC * FPS}>
          <Cta short />
        </Series.Sequence>
      </Series>
    </Backdrop>
  );
}
