/**
 * The overlay that the recordings show on top of the app: a cursor that follows the mouse, a
 * ripple on each click, and a keycap for each shortcut key. Playwright adds it to each page with
 * `addInitScript`, so this function runs in the browser and must not use outside values.
 */
export function installOverlay(): void {
  const mount = (): void => {
    if (document.getElementById("promo-overlay")) return;
    const host = document.createElement("div");
    host.id = "promo-overlay";
    host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        .cursor { position:absolute; left:0; top:0; width:26px; height:26px; will-change:transform;
          filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.45)); transition: scale 120ms ease-out; }
        .cursor.down { scale: 0.86; }
        .ripple { position:absolute; width:44px; height:44px; margin:-22px 0 0 -22px;
          border-radius:50%; border:3px solid oklch(0.76 0.14 58); }
        .key { position:absolute; left:50%; bottom:56px; translate:-50% 0; padding:10px 22px;
          border-radius:12px; font:600 26px/1 "JetBrains Mono Variable", ui-monospace, monospace;
          color:oklch(0.935 0.009 80); background:oklch(0.22 0.01 60 / 0.92);
          border:1px solid oklch(0.36 0.013 60); box-shadow:0 4px 0 oklch(0.3 0.011 60),
          0 12px 32px rgb(0 0 0 / 0.4); opacity:0; }
      </style>
      <svg class="cursor" viewBox="0 0 26 26" aria-hidden="true">
        <path d="M3 2 L3 21 L8.2 16.4 L11.6 24 L15 22.5 L11.7 15 L19 15 Z"
          fill="white" stroke="black" stroke-width="1.6" stroke-linejoin="round"/>
      </svg>
      <div class="key"></div>`;
    document.documentElement.append(host);

    const cursor = root.querySelector<SVGElement>(".cursor");
    const key = root.querySelector<HTMLElement>(".key");
    if (!cursor || !key) return;
    const place = (x: number, y: number): void => {
      cursor.style.transform = `translate(${x - 3}px, ${y - 2}px)`;
    };
    place(innerWidth * 0.62, innerHeight * 0.58);
    window.addEventListener("mousemove", (e) => place(e.clientX, e.clientY), true);
    window.addEventListener(
      "mousedown",
      (e) => {
        cursor.classList.add("down");
        const ripple = document.createElement("div");
        ripple.className = "ripple";
        ripple.style.left = `${e.clientX}px`;
        ripple.style.top = `${e.clientY}px`;
        root.append(ripple);
        ripple
          .animate(
            [
              { transform: "scale(0.3)", opacity: 0.95 },
              { transform: "scale(1.6)", opacity: 0 },
            ],
            { duration: 520, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
          )
          .finished.then(
            () => ripple.remove(),
            () => ripple.remove(),
          );
      },
      true,
    );
    window.addEventListener("mouseup", () => cursor.classList.remove("down"), true);

    Object.assign(window, {
      promoKey: (label: string): void => {
        key.textContent = label;
        key.animate(
          [
            { opacity: 0, transform: "translateY(12px) scale(0.92)" },
            { opacity: 1, transform: "translateY(0) scale(1)", offset: 0.12 },
            { opacity: 1, transform: "translateY(0) scale(1)", offset: 0.8 },
            { opacity: 0, transform: "translateY(-6px) scale(0.98)" },
          ],
          { duration: 1500, easing: "ease-out" },
        );
      },
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
}
