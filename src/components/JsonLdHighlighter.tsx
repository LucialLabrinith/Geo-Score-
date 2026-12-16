import React from 'react';
import { CopyButton } from './CopyButton';

interface JsonLdHighlighterProps {
  jsonString: string;
}

function highlightJsonLine(line: string): React.ReactNode {
  const tokens: React.ReactNode[] = [];
  const regex =
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(
        <span key={`p-${keyIdx++}`} className="text-slate-500">
          {line.slice(lastIndex, match.index)}
        </span>
      );
    }

    const token = match[0];
    if (token.startsWith('"')) {
      if (match[2]) {
        // Property key
        const colonIdx = token.lastIndexOf(':');
        const keyPart = token.slice(0, colonIdx);
        tokens.push(
          <span key={`k-${keyIdx++}`} className="text-cyan-300">
            {keyPart}
          </span>
        );
        tokens.push(
          <span key={`c-${keyIdx++}`} className="text-slate-400">
            :
          </span>
        );
      } else {
        // String value
        tokens.push(
          <span key={`s-${keyIdx++}`} className="text-emerald-300">
            {token}
          </span>
        );
      }
    } else if (/true|false|null/.test(token)) {
      tokens.push(
        <span key={`b-${keyIdx++}`} className="text-amber-300">
          {token}
        </span>
      );
    } else {
      tokens.push(
        <span key={`n-${keyIdx++}`} className="text-amber-200">
          {token}
        </span>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push(
      <span key={`e-${keyIdx++}`} className="text-slate-400">
        {line.slice(lastIndex)}
      </span>
    );
  }

  return tokens.length > 0 ? tokens : <span className="text-slate-400">{line}</span>;
}

export const JsonLdHighlighter: React.FC<JsonLdHighlighterProps> = ({
  jsonString,
}) => {
  const readyScriptTag = `<script type="application/ld+json">\n${jsonString}\n</script>`;
  const lines = jsonString.split('\n');

  let graphCount = 0;
  try {
    const parsed = JSON.parse(jsonString);
    if (Array.isArray(parsed['@graph'])) {
      graphCount = parsed['@graph'].length;
    } else if (parsed['@type']) {
      graphCount = 1;
    }
  } catch {
    graphCount = 0;
  }

  return (
    <div className="glass-panel rounded-2xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-900/10 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.02]">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Structured Schema Payload
          </h3>
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            <span>application/ld+json</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{lines.length} lines</span>
            {graphCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums text-emerald-700 dark:text-emerald-300 font-medium">
                  {graphCount} validated schema entities
                </span>
              </>
            )}
          </div>
        </div>
        <CopyButton
          text={readyScriptTag}
          label="Copy Ready-to-Paste <script>"
          copiedLabel="Copied!"
          className="bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-800 dark:text-emerald-200"
        />
      </div>

      <div className="overflow-x-auto p-5 bg-[#0a101f] max-h-[540px] overflow-y-auto">
        <pre className="font-mono text-[12.5px] leading-6">
          <code>
            <div className="flex">
              <span className="select-none w-9 shrink-0 text-right pr-4 text-slate-600 tabular-nums">
                1
              </span>
              <span className="text-amber-300/90">
                {'<script type="application/ld+json">'}
              </span>
            </div>
            {lines.map((line, index) => (
              <div
                key={index}
                className="flex hover:bg-white/[0.03] rounded px-1 -mx-1"
              >
                <span className="select-none w-9 shrink-0 text-right pr-4 text-slate-600 tabular-nums">
                  {index + 2}
                </span>
                <span className="whitespace-pre">{highlightJsonLine(line)}</span>
              </div>
            ))}
            <div className="flex">
              <span className="select-none w-9 shrink-0 text-right pr-4 text-slate-600 tabular-nums">
                {lines.length + 2}
              </span>
              <span className="text-amber-300/90">{'</script>'}</span>
            </div>
          </code>
        </pre>
      </div>
    </div>
  );
};
