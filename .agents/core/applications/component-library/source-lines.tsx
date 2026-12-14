import { memo } from 'react';

// Color only recognizable tokens. Keep the source, including every newline,
// as text nodes so selection and 'copy' both reproduce the contract verbatim.
const tokens =
  /(\/\/[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:async|await|import|type|interface|from|export|function|default|const|let|if|return|else|true|false|null|undefined|as|new|void|readonly)\b|\b[A-Z][\w$]*|\b\d+(?:\.\d+)?\b)/g;
function tokenKind(token: string) {
  if (token.startsWith('//')) return 'comment';
  if (/^["']/.test(token)) return 'string';
  if (/^\d/.test(token)) return 'number';
  if (/^[A-Z]/.test(token)) return 'symbol';
  return 'keyword';
}
export const SourceLines = memo(function SourceLines({ source }: { source: string }) {
  const lines = source.split('\n');
  return (
    <code>
      {lines.map((line, index) => (
        <span className="source-line" data-line={index + 1} key={index}>
          {line.split(tokens).map((part, i) =>
            i % 2 ? (
              <span data-token={tokenKind(part)} key={i}>
                {part}
              </span>
            ) : (
              part
            ),
          )}
          {index < lines.length - 1 ? '\n' : ''}
        </span>
      ))}
    </code>
  );
});
