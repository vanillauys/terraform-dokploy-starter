import { Video } from "@remotion/media";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

import type { CursorPoint, Recording } from "../../timeline";
import { SITE } from "../brand";
import { clamp, SceneTitle, useEnter, useVertical, Window } from "../components";

/** The cursor position at a time: the last point at or before it. */
function at(track: CursorPoint[], t: number): { x: number; y: number } {
  let point = track[0] ?? { t: 0, x: 0.5, y: 0.5 };
  for (const p of track) {
    if (p.t > t) break;
    point = p;
  }
  return point;
}

/** A smooth focus point: the mean cursor position over a window that looks a little ahead. */
export function focusAt(track: CursorPoint[], t: number): { x: number; y: number } {
  const samples = 16;
  let [x, y] = [0, 0];
  for (let i = 0; i < samples; i++) {
    const p = at(track, t - 0.9 + (i / (samples - 1)) * 1.3);
    x += p.x;
    y += p.y;
  }
  return { x: x / samples, y: y / samples };
}

/** The recording, zoomed toward the smooth cursor focus. */
export function ZoomedVideo({
  recording,
  zoom,
  width,
  height,
  playbackRate = 1,
}: {
  recording: Recording & { src: string };
  zoom: number;
  width: number;
  height: number;
  playbackRate?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame / fps) * playbackRate;
  const end = recording.durationSec;
  const focus = focusAt(recording.cursor, t);
  const envelope =
    interpolate(t, [0.5, 1.6], [0, 1], clamp) *
    interpolate(t, [end - 1.1, end - 0.2], [1, 0], clamp);
  const scale = 1 + (zoom - 1) * envelope;
  // The recording covers the box. A box that is narrower than 16:9 crops the sides.
  const videoHeight = height;
  const videoWidth = Math.max(width, (height * 16) / 9);
  const cropX = (videoWidth - width) * Math.min(1, Math.max(0, (focus.x - 0.2) / 0.6));
  const ox = Math.min(0.85, Math.max(0.15, focus.x)) * videoWidth;
  const oy = Math.min(0.85, Math.max(0.15, focus.y)) * videoHeight;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: -cropX,
          top: 0,
          width: videoWidth,
          height: videoHeight,
          transformOrigin: `${ox}px ${oy}px`,
          transform: `scale(${scale})`,
        }}
      >
        <Video
          src={recording.src}
          muted
          playbackRate={playbackRate}
          style={{ width: "100%", height: "100%" }}
        />
      </div>
    </div>
  );
}

export function Recorded({
  recording,
  title,
  zoom,
  step,
  playbackRate = 1,
}: {
  recording: Recording & { src: string };
  title: string | undefined;
  zoom: number;
  step: string;
  playbackRate?: number;
}) {
  const vertical = useVertical();
  const enter = useEnter(0, 20);
  // Main: a 1440x810 screen, so the 1440 CSS pixel recording shows at its real size.
  const screen = vertical ? { width: 1000, height: 1180 } : { width: 1440, height: 810 };
  const bar = vertical ? 54 : 42;
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          top: vertical ? 120 : 26,
          left: vertical ? 40 : 240,
          right: vertical ? 40 : 240,
        }}
      >
        {title ? <SceneTitle text={title} step={step} /> : null}
      </div>
      <Window
        url={SITE}
        barHeight={bar}
        style={{
          position: "absolute",
          top: vertical ? 220 : 88,
          width: screen.width,
          height: screen.height + bar,
          opacity: enter,
          transform: `translateY(${(1 - enter) * 40}px) scale(${0.97 + enter * 0.03})`,
        }}
      >
        <ZoomedVideo
          recording={recording}
          zoom={vertical ? zoom + 0.1 : zoom}
          width={screen.width}
          height={screen.height}
          playbackRate={playbackRate}
        />
      </Window>
    </AbsoluteFill>
  );
}
