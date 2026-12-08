// Inline markdown parser for @react-pdf/renderer Text. AI-generated content
// (editorial notes, narratives, the playbook chapter bodies) frequently
// emits **bold** and *italic* even when the prompt asks for plain text — we
// render those as nested <Text> with fontWeight/fontStyle so the PDF doesn't
// show raw asterisks.
//
// Supported syntax (intentionally minimal; this is not a markdown parser):
//   **bold**          → bold
//   __bold__          → bold
//   *italic*          → italic
//   _italic_          → italic
//   ***bold italic*** → both
// Anything that doesn't match falls through as literal text.

import { Text } from '@react-pdf/renderer';
import type { Style } from '@react-pdf/types';
import { Fragment } from 'react';

interface InlineSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

const TOKEN_RE = /(\*\*\*[^*\n]+?\*\*\*|\*\*[^*\n]+?\*\*|__[^_\n]+?__|\*[^*\n]+?\*|_[^_\n]+?_)/g;

export function parseInline(input: string): InlineSpan[] {
  if (!input) return [];
  const out: InlineSpan[] = [];
  let last = 0;
  for (const m of input.matchAll(TOKEN_RE)) {
    const start = m.index ?? 0;
    if (start > last) out.push({ text: input.slice(last, start) });
    const tok = m[0];
    if (tok.startsWith('***') && tok.endsWith('***')) {
      out.push({ text: tok.slice(3, -3), bold: true, italic: true });
    } else if ((tok.startsWith('**') && tok.endsWith('**')) || (tok.startsWith('__') && tok.endsWith('__'))) {
      out.push({ text: tok.slice(2, -2), bold: true });
    } else {
      out.push({ text: tok.slice(1, -1), italic: true });
    }
    last = start + tok.length;
  }
  if (last < input.length) out.push({ text: input.slice(last) });
  return out;
}

export function RichText({ text, style }: { text: string; style?: Style | Style[] }) {
  const spans = parseInline(text);
  if (spans.length === 0) return <Text style={style}>{text}</Text>;
  // Note: Sora is registered without an italic face (only 400/600/700), so
  // *italic* tokens render as plain text rather than crashing the font
  // resolver. **bold** still renders bold.
  return (
    <Text style={style}>
      {spans.map((s, i) => (
        <Fragment key={i}>
          {s.bold ? (
            <Text style={{ fontWeight: 700 }}>{s.text}</Text>
          ) : (
            s.text
          )}
        </Fragment>
      ))}
    </Text>
  );
}

// Drop-in replacement for the local Paragraphs() helper duplicated across
// every activity renderer. Splits on blank lines and renders each block via
// RichText so inline **bold** / *italic* survive into the PDF.
export function Paragraphs({ text, style }: { text: string; style: Style | Style[] }) {
  const blocks = (text || '').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((block, i) => {
        const merged = i > 0 ? [style, { marginTop: 6 } as Style].flat() : style;
        return <RichText key={i} text={block} style={merged} />;
      })}
    </>
  );
}
