import type { ReactNode } from 'react';

/**
 * Split a prompt template on `[PLACEHOLDER]` tokens and wrap each token in a
 * subtle pill so the reader can see at a glance what needs to be filled in
 * before sending the prompt to the AI. Nested brackets aren't supported —
 * we match the shortest possible span between `[` and `]`, which matches
 * the convention used throughout the course's prompt templates.
 */
export function renderTemplateWithHighlights(text: string): ReactNode {
  const parts = text.split(/(\[[^\]\n]+\])/g);
  return parts.map((part, i) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      return (
        <span
          key={i}
          className="inline rounded bg-primary/10 border border-primary/25 text-primary font-semibold px-1.5 py-px text-[0.92em]"
        >
          {part}
        </span>
      );
    }
    return <span key={i}>{part}</span>;
  });
}
