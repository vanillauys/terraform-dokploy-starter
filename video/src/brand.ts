/**
 * The brand of the app, from the dark theme tokens and the fonts of `src/index.css` in the app.
 */
import archivo from "@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2";
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2";
import mono from "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2";
import { loadFont } from "@remotion/fonts";

/** The dark theme tokens of the app. */
export const C = {
  background: "oklch(0.17 0.008 60)",
  foreground: "oklch(0.935 0.009 80)",
  card: "oklch(0.2 0.009 60)",
  popover: "oklch(0.22 0.01 60)",
  primary: "oklch(0.76 0.14 58)",
  primaryForeground: "oklch(0.2 0.03 45)",
  secondary: "oklch(0.26 0.011 60)",
  muted: "oklch(0.24 0.01 60)",
  mutedForeground: "oklch(0.72 0.014 75)",
  accent: "oklch(0.29 0.04 52)",
  accentForeground: "oklch(0.92 0.05 65)",
  destructive: "oklch(0.72 0.17 27)",
  border: "oklch(0.3 0.011 60)",
  input: "oklch(0.36 0.013 60)",
  code: "oklch(0.155 0.008 60)",
  gutter: "oklch(0.62 0.014 65)",
  success: "oklch(0.78 0.13 150)",
  gridDot: "oklch(0.27 0.01 60)",
  chart2: "oklch(0.75 0.1 200)",
  chart5: "oklch(0.7 0.08 260)",
} as const;

export const FONT = {
  heading: '"Archivo Variable", "Geist Variable", sans-serif',
  sans: '"Geist Variable", ui-sans-serif, sans-serif',
  mono: '"JetBrains Mono Variable", ui-monospace, monospace',
} as const;

/** The app shows the headings with `font-stretch: 125%`. */
export const EXPANDED = "125%";

export const SITE = "dokploy-starter.wihan.dev";
export const REPO = "github.com/vanillauys/terraform-dokploy-starter";
export const PROVIDER = "vanillauys/dokploy";

void loadFont({ family: "Archivo Variable", url: archivo, weight: "100 900", stretch: "62% 125%" });
void loadFont({ family: "Geist Variable", url: geist, weight: "100 900" });
void loadFont({ family: "JetBrains Mono Variable", url: mono, weight: "100 800" });
