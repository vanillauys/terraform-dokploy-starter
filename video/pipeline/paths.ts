import { fileURLToPath } from "node:url";

/** The `video/` folder. */
export const VIDEO_DIR = fileURLToPath(new URL("..", import.meta.url));
/** The repository root, with the app. */
export const ROOT_DIR = fileURLToPath(new URL("../..", import.meta.url));
/** The Remotion public folder. The pipeline writes its output here. */
export const PUBLIC_DIR = `${VIDEO_DIR}public`;
export const TIMELINE_FILE = `${PUBLIC_DIR}/timeline.json`;
export const VOICE_DIR = `${PUBLIC_DIR}/voice`;
export const RECORDINGS_DIR = `${PUBLIC_DIR}/recordings`;
export const CACHE_DIR = `${VIDEO_DIR}.cache`;
export const OUT_DIR = `${VIDEO_DIR}out`;
