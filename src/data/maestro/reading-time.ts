import type { ContentBlock } from './types';

/** Avg reading pace for prose in Portuguese. Intentionally on the slower side. */
const WORDS_PER_MINUTE = 200;

/** Flat minutes added for each interactive element. */
const EXERCISE_FLAT_MINUTES = 3;
const ACTIVITY_FLAT_MINUTES = 3;

function wordCount(s: string | undefined | null): number {
  if (!s) return 0;
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Estimates reading time (minutes) for a bloco's blocks. Floors at 2 minutes so
 * ultra-short blocos (e.g. pure activity) still show a reasonable number.
 */
export function estimateBlocoMinutes(blocks: ContentBlock[]): number {
  let words = 0;
  let extraMinutes = 0;

  for (const b of blocks) {
    switch (b.type) {
      case 'heading':
      case 'paragraph':
        words += wordCount(b.text);
        break;
      case 'list':
        for (const item of b.items) words += wordCount(item);
        break;
      case 'table':
        for (const h of b.headers) words += wordCount(h);
        for (const row of b.rows) for (const cell of row) words += wordCount(cell);
        break;
      case 'callout':
        words += wordCount(b.text);
        break;
      case 'example':
        words += wordCount(b.title) + wordCount(b.text);
        break;
      case 'exercise':
        words += wordCount(b.title) + wordCount(b.instructions);
        if (b.items) for (const item of b.items) words += wordCount(item);
        extraMinutes += EXERCISE_FLAT_MINUTES;
        break;
      case 'prompt':
        words += wordCount(b.title) + wordCount(b.template);
        break;
      case 'activity':
        extraMinutes += ACTIVITY_FLAT_MINUTES;
        break;
    }
  }

  const readingMinutes = words / WORDS_PER_MINUTE;
  const total = Math.round(readingMinutes + extraMinutes);
  return Math.max(2, total);
}

/** Count of each interactive block type — used in the BlocoHero badges. */
export function countInteractiveBlocks(blocks: ContentBlock[]): {
  exercises: number;
  activities: number;
  prompts: number;
} {
  let exercises = 0;
  let activities = 0;
  let prompts = 0;
  for (const b of blocks) {
    if (b.type === 'exercise') exercises += 1;
    // Only Aplique-Agora blocks count as "atividades". IA-na-Prática tools and
    // Revisor IA validators carry the same `activity` type but with a kind
    // discriminator and are intentionally excluded from the count.
    else if (b.type === 'activity' && (b.kind === undefined || b.kind === 'aplique')) activities += 1;
    else if (b.type === 'prompt') prompts += 1;
  }
  return { exercises, activities, prompts };
}
