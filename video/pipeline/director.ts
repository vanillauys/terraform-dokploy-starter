import type { Locator, Page } from "playwright-core";

import type { CursorPoint } from "../timeline";

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, Math.max(0, ms)));

/** A small seeded random generator, so that each run types and moves the same way. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeInOutCubic = (u: number): number => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

/**
 * Drives a page at a human pace: smooth cursor moves, clicks, typing with a varied delay, and
 * shortcut keys with a keycap. `beat()` waits a share of the free time of the scene.
 */
export class Director {
  readonly track: CursorPoint[] = [];
  /** The sum of the beat weights that the sequence used. */
  beats = 0;
  private x: number;
  private y: number;
  private clock = Date.now();
  private readonly random = mulberry32(7);

  constructor(
    readonly page: Page,
    private readonly beatMs: number,
    private readonly viewport: { width: number; height: number },
  ) {
    this.x = viewport.width * 0.62;
    this.y = viewport.height * 0.58;
  }

  /** Puts the mouse where the overlay shows the cursor at the start. */
  async ready(): Promise<void> {
    await this.page.mouse.move(this.x, this.y);
  }

  /** Starts the cursor track clock. */
  startClock(at = Date.now()): void {
    this.clock = at;
    this.track.length = 0;
    this.note();
  }

  private note(): void {
    this.track.push({
      t: (Date.now() - this.clock) / 1000,
      x: this.x / this.viewport.width,
      y: this.y / this.viewport.height,
    });
  }

  async moveTo(tx: number, ty: number): Promise<void> {
    const [fx, fy] = [this.x, this.y];
    const dist = Math.hypot(tx - fx, ty - fy);
    if (dist < 1) return;
    const duration = Math.min(1000, 380 + dist * 0.45);
    const steps = Math.max(8, Math.round(duration / 16));
    // A slight arc, as a hand moves.
    const bend = Math.min(40, dist * 0.08) * (this.random() < 0.5 ? -1 : 1);
    const [nx, ny] = [-(ty - fy) / dist, (tx - fx) / dist];
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const e = easeInOutCubic(u);
      const arc = Math.sin(Math.PI * u) * bend;
      this.x = fx + (tx - fx) * e + nx * arc;
      this.y = fy + (ty - fy) * e + ny * arc;
      const started = Date.now();
      await this.page.mouse.move(this.x, this.y);
      this.note();
      await sleep(16 - (Date.now() - started));
    }
  }

  /** Moves the cursor to a point of an element. `fx` and `fy` are fractions of its box. */
  async to(locator: Locator, fx = 0.5, fy = 0.5): Promise<void> {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error(`No box for ${locator.toString()}`);
    await this.moveTo(box.x + box.width * fx, box.y + box.height * fy);
  }

  async click(locator: Locator, fx = 0.5, fy = 0.5): Promise<void> {
    await this.to(locator, fx, fy);
    await sleep(140);
    await this.page.mouse.down();
    await sleep(90);
    await this.page.mouse.up();
    await sleep(120);
  }

  async type(text: string): Promise<void> {
    for (const char of text) {
      await this.page.keyboard.type(char);
      await sleep(55 + this.random() * 70 + (char === " " ? 60 : 0));
    }
  }

  /** Presses a key. With a label, the overlay shows a keycap first. */
  async key(combo: string, label?: string): Promise<void> {
    if (label !== undefined) {
      await this.page.evaluate((text) => {
        const show = Reflect.get(window, "promoKey");
        if (typeof show === "function") show(text);
      }, label);
      await sleep(260);
    }
    await this.page.keyboard.press(combo);
  }

  /** Waits a share of the free time of the scene. A larger weight waits longer. */
  async beat(weight = 1): Promise<void> {
    this.beats += weight;
    await sleep(this.beatMs * weight);
  }

  async wait(ms: number): Promise<void> {
    await sleep(ms);
  }
}
