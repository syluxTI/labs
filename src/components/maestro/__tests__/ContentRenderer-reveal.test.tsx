import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from '@testing-library/react';
import { ContentRenderer } from '../ContentRenderer';

/* ─── Source-lint regression: Reveal viewport.amount must be "some" ── */
/* The original bug (bb237de) was using `viewport={{ amount: 0.15 }}` on
   framer-motion's whileInView. The IntersectionObserver's maximum
   reported ratio for an element is `viewport_height / element_height`,
   so any `amount > viewport_height / element_height` is mathematically
   unreachable — the trigger never fires and the wrapper stays at
   opacity:0 forever. On a 700px mobile viewport the cutoff is ~4666px
   element height; the 30-day calendar activity renders taller than
   that. Fix: `amount: 'some'` (any-pixel) sidesteps the math entirely.

   This test reads ContentRenderer.tsx as text, extracts the Reveal
   function body, and rejects any numeric amount value. */

describe('ContentRenderer · Reveal viewport math', () => {
  it('Reveal uses amount: "some" so tall blocks can always trigger whileInView', () => {
    const path = resolve(__dirname, '../ContentRenderer.tsx');
    const source = readFileSync(path, 'utf8');

    // Pull just the Reveal function body.
    const revealMatch = source.match(/function\s+Reveal\b[\s\S]+?\n\}/);
    expect(revealMatch, 'Reveal function not found in ContentRenderer.tsx').toBeTruthy();
    const revealBody = revealMatch![0];

    // Reject any numeric amount value. Acceptable: 'some' or 'all'.
    const numericAmount = revealBody.match(/amount:\s*([\d.]+)/);
    expect(
      numericAmount,
      `Reveal must not use a numeric viewport.amount (found "${numericAmount?.[0]}"). ` +
        'Numeric thresholds are unreachable for elements taller than ' +
        'viewport_height / threshold, which strands tall content at opacity:0. ' +
        "Use 'some' (any-pixel) instead.",
    ).toBeNull();

    // Positive check: amount IS set to 'some' or 'all' (not omitted entirely).
    expect(revealBody).toMatch(/amount:\s*['"](some|all)['"]/);
  });
});

/* ─── Renderer doesn't crash on edge inputs ───────────────────────── */

describe('ContentRenderer · structural safety', () => {
  it('renders paragraphs without throwing', () => {
    const { container } = render(
      <ContentRenderer blocks={[{ type: 'paragraph', text: 'Lead paragraph' }]} />,
    );
    expect(container.textContent).toMatch(/Lead paragraph/);
  });

  it('skips unknown activity keys gracefully (no crash)', () => {
    const { container } = render(
      <ContentRenderer
        blocks={[
          { type: 'paragraph', text: 'Just a paragraph' },
          { type: 'activity', activity_key: 'definitely-not-a-real-activity-key' },
        ]}
      />,
    );
    expect(container.textContent).toMatch(/Just a paragraph/);
    expect(container.textContent).not.toMatch(/Sua vez/i);
  });
});
