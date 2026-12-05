import { defineConfig } from "@playwright/test";

const PORT = 4327;

/**
 * NixOS cannot run the browsers that Playwright downloads. Set PLAYWRIGHT_CHROME_PATH to a local
 * Chrome there. CI uses the bundled Chromium.
 */
const chrome = process.env.PLAYWRIGHT_CHROME_PATH;
const launchOptions = chrome ? { executablePath: chrome } : {};

/** The mobile project runs only the specs that check the small layout. */
const MOBILE_SPECS = /\/(load|mobile|scroll|a11y)\.spec\.ts$/;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    launchOptions,
  },
  projects: [
    {
      name: "desktop",
      testIgnore: /mobile\.spec\.ts$/,
      use: { browserName: "chromium", viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      testMatch: MOBILE_SPECS,
      use: {
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `bun run build && bunx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
