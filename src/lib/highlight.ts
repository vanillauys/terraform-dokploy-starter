import type { HighlighterCore } from "shiki/core";

export type Lang = "hcl" | "markdown";

export function langOf(path: string): Lang {
  return path.endsWith(".md") ? "markdown" : "hcl";
}

let highlighter: Promise<HighlighterCore> | undefined;

/** Loads shiki once, with only the grammars and themes that the preview needs. */
export function loadHighlighter(): Promise<HighlighterCore> {
  highlighter ??= (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([
      import("shiki/core"),
      import("shiki/engine/javascript"),
    ]);
    return createHighlighterCore({
      themes: [
        import("@shikijs/themes/github-light-default"),
        import("@shikijs/themes/github-dark-default"),
      ],
      langs: [
        import("@shikijs/langs/hcl"),
        import("@shikijs/langs/markdown"),
        import("@shikijs/langs/shellscript"),
      ],
      engine: createJavaScriptRegexEngine(),
    });
  })();
  highlighter.catch(() => {
    highlighter = undefined;
  });
  return highlighter;
}

const LINE = '<span class="line">';
const CACHE_SIZE = 40;
const cache = new Map<string, string>();

/** Highlights a text once. A later call with the same text and grammar reads the cache. */
function linesHtml(hl: HighlighterCore, code: string, lang: Lang): string {
  const key = `${lang}\n${code}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const html = hl.codeToHtml(code, {
    lang,
    themes: { light: "github-light-default", dark: "github-dark-default" },
    defaultColor: false,
  });
  const start = html.indexOf("<code>");
  const end = html.lastIndexOf("</code>");
  const lines = start === -1 || end === -1 ? "" : html.slice(start + "<code>".length, end);
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value ?? "");
  cache.set(key, lines);
  return lines;
}

/**
 * Returns the HTML of the lines only, without the `pre` and `code` wrappers, so that the plain
 * text view and the highlighted view share one layout. `changed` holds 1-based line numbers.
 */
export function highlightLines(
  hl: HighlighterCore,
  code: string,
  lang: Lang,
  changed: ReadonlySet<number>,
): string {
  const html = linesHtml(hl, code, lang);
  if (changed.size === 0) return html;
  const parts = html.split(LINE);
  return parts
    .map((part, i) =>
      i === 0 ? part : (changed.has(i) ? '<span class="line line-changed">' : LINE) + part,
    )
    .join("");
}
