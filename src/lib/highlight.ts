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
  const html = hl.codeToHtml(code, {
    lang,
    themes: { light: "github-light-default", dark: "github-dark-default" },
    defaultColor: false,
    transformers: [
      {
        line(node, line) {
          if (changed.has(line)) this.addClassToHast(node, "line-changed");
        },
      },
    ],
  });
  const start = html.indexOf("<code>");
  const end = html.lastIndexOf("</code>");
  return start === -1 || end === -1 ? "" : html.slice(start + "<code>".length, end);
}
