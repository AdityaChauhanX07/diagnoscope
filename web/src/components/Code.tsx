import { Highlight, type PrismTheme } from "prism-react-renderer";

// Colors come from CSS variables so the same theme serves light and dark.
const THEME: PrismTheme = {
  plain: { color: "var(--code-name)", backgroundColor: "transparent" },
  styles: [
    { types: ["keyword", "builtin", "boolean"], style: { color: "var(--code-keyword)" } },
    { types: ["string", "char"], style: { color: "var(--code-string)" } },
    { types: ["number"], style: { color: "var(--code-number)" } },
    { types: ["comment"], style: { color: "var(--code-comment)", fontStyle: "italic" } },
    { types: ["punctuation", "operator"], style: { color: "var(--ink-2)" } },
  ],
};

/** Python source, with the lines in changed marked. */
export function Code({ source, changed }: { source: string; changed?: Set<number> }) {
  return (
    <Highlight code={source.replace(/\s+$/, "")} language="python" theme={THEME}>
      {({ tokens, getLineProps, getTokenProps }) => (
        <pre className="code">
          {tokens.map((line, i) => (
            <span
              key={i}
              {...getLineProps({ line })}
              className={`code-line ${changed?.has(i) ? "changed" : ""}`}
            >
              {changed?.has(i) && <span className="sr-only">changed by the repair: </span>}
              {line.map((token, j) => (
                <span key={j} {...getTokenProps({ token })} />
              ))}
              {"\n"}
            </span>
          ))}
        </pre>
      )}
    </Highlight>
  );
}

/** The lines an automatic repair tool removed and added, as a unified diff. */
export function RepairDiff({ diff }: { diff: string }) {
  const lines = diff.split("\n").filter((l) => l.startsWith("+") || l.startsWith("-"));
  if (!lines.length) return <p className="muted small">{diff}</p>;
  return (
    <pre className="code" aria-label="Lines the repair tool changed">
      {lines.map((line, i) => {
        const added = line.startsWith("+");
        return (
          <span key={i} className={`code-line ${added ? "added" : "removed"}`}>
            <span className="mark" aria-hidden="true">
              {added ? "+" : "−"}
            </span>
            <span className="sr-only">{added ? "added: " : "removed: "}</span>
            {line.slice(1)}
            {"\n"}
          </span>
        );
      })}
    </pre>
  );
}
