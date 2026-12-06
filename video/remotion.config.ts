import { Config } from "@remotion/cli/config";

// NixOS cannot run the Chrome Headless Shell that Remotion downloads. Set
// REMOTION_CHROME_PATH (or PLAYWRIGHT_CHROME_PATH) to a local Chrome there.
const chrome = process.env.REMOTION_CHROME_PATH ?? process.env.PLAYWRIGHT_CHROME_PATH;
if (chrome) Config.setBrowserExecutable(chrome);
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
