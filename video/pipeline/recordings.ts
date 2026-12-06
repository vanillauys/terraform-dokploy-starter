/**
 * The named Playwright action sequences of the recording scenes. Each scene starts from the URL
 * where the previous scene stopped, so the config grows from scene to scene.
 */
import type { Page } from "playwright-core";

import type { RecordingName } from "../script";
import type { Director } from "./director";

export interface Sequence {
  /** Steps before the recording starts. The video does not show them. */
  prep?: (page: Page) => Promise<void>;
  run: (d: Director, page: Page) => Promise<void>;
}

const blur = (page: Page): Promise<void> =>
  page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

export const SEQUENCES: Record<RecordingName, Sequence> = {
  preset: {
    run: async (d, page) => {
      await d.beat(0.6);
      await d.click(page.getByTestId("preset-open"));
      await page.getByTestId("preset-full-stack").waitFor();
      await d.beat(0.6);
      await d.to(page.getByTestId("preset-databases"));
      await d.beat(0.3);
      await d.click(page.getByTestId("preset-full-stack"));
      await page.getByRole("dialog").waitFor({ state: "detached" });
      await d.beat(1);
      await d.to(page.getByTestId("code-region"), 0.45, 0.35);
      await d.beat(1.2);
    },
  },
  edit: {
    prep: async (page) => {
      await page.getByTestId("tile-project").click();
      await page.getByLabel("Project name", { exact: true }).waitFor();
    },
    run: async (d, page) => {
      await d.beat(0.4);
      await d.click(page.getByLabel("Project name", { exact: true }), 0.3);
      await d.key("ControlOrMeta+A");
      await d.type("acme-prod");
      await d.beat(0.6);
      await d.click(page.getByLabel("Description", { exact: true }), 0.3);
      await d.key("ControlOrMeta+A");
      await d.type("Client API");
      await d.beat(0.6);
      await d.to(page.getByTestId("code-region"), 0.4, 0.3);
      await d.beat(1);
    },
  },
  resources: {
    prep: blur,
    run: async (d, page) => {
      await d.beat(0.4);
      await d.key("r", "R");
      await page.getByTestId("resource-picker-input").waitFor();
      await d.beat(0.5);
      await d.type("redirect");
      await d.beat(0.6);
      await d.key("Enter", "Enter");
      await page.getByTestId("resource-picker").waitFor({ state: "detached" });
      await d.beat(0.8);
      await d.to(page.locator("#resources-0-name"), 0.5, 0.5);
      await d.beat(0.6);
      await d.to(page.getByTestId("code-region"), 0.4, 0.3);
      await d.beat(1);
    },
  },
  download: {
    prep: async (page) => {
      await blur(page);
      await page.mouse.wheel(0, -2000);
    },
    run: async (d, page) => {
      await d.beat(0.4);
      const entry = page.getByTestId("file-tab-variables.tf");
      if (!(await entry.isVisible())) await d.click(page.getByTestId("side-files"));
      await d.click(entry);
      await d.beat(0.8);
      await d.to(page.getByTestId("code-region"), 0.22, 0.55);
      await d.beat(0.8);
      await blur(page);
      await d.key("s", "S");
      await d.beat(1.2);
    },
  },
};
