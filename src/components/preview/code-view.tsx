import { memo, useMemo } from "react";
import type { HighlighterCore } from "shiki/core";

import { highlightLines, langOf } from "@/lib/highlight";

/**
 * Shows a file with line numbers. The plain view and the highlighted view use the same markup
 * (`span.line` in `pre > code`), so the upgrade to colors does not move a pixel.
 */
export const CodeView = memo(function CodeView({
  path,
  content,
  changed,
  highlighter,
}: {
  path: string;
  content: string;
  changed: ReadonlySet<number>;
  highlighter: HighlighterCore | undefined;
}) {
  const code = content.endsWith("\n") ? content.slice(0, -1) : content;
  const className = "code-view min-w-max py-4 font-mono text-xs leading-5 text-code-foreground";
  const lang = langOf(path);
  const html = useMemo(
    () => (highlighter ? highlightLines(highlighter, code, lang, changed) : undefined),
    [highlighter, code, lang, changed],
  );
  if (html !== undefined) {
    return (
      <pre className={className} data-highlighted="true">
        <code
          // The HTML comes from shiki, which escapes the file content.
          dangerouslySetInnerHTML={{
            __html: html,
          }}
        />
      </pre>
    );
  }
  return (
    <pre className={className} data-highlighted="false">
      <code>
        {code.split("\n").map((line, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- A line has no id. The line number is the identity.
          <span key={i}>
            {i > 0 && "\n"}
            <span className={changed.has(i + 1) ? "line line-changed" : "line"}>{line}</span>
          </span>
        ))}
      </code>
    </pre>
  );
});
