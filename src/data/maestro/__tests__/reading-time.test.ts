import { describe, it, expect } from 'vitest';
import type { ContentBlock } from '../types';
import { estimateBlocoMinutes, countInteractiveBlocks } from '../reading-time';

describe('estimateBlocoMinutes', () => {
  it('floors at 2 minutes for empty or trivial blocos', () => {
    expect(estimateBlocoMinutes([])).toBe(2);
    expect(estimateBlocoMinutes([
      { type: 'heading', level: 2, text: 'Hi' },
    ])).toBe(2);
  });

  it('sums word counts across paragraphs at 200 wpm', () => {
    const words400 = Array(400).fill('palavra').join(' ');
    const blocks: ContentBlock[] = [{ type: 'paragraph', text: words400 }];
    expect(estimateBlocoMinutes(blocks)).toBe(2);
  });

  it('adds +3 per exercise and +3 per activity', () => {
    const blocks: ContentBlock[] = [
      { type: 'exercise', title: 'x', instructions: 'y' },
      { type: 'activity', activity_key: 'k' },
    ];
    // barely any words + 6 flat minutes = 6, floored to max(2, 6) = 6
    expect(estimateBlocoMinutes(blocks)).toBe(6);
  });

  it('combines prose and interactive', () => {
    const words600 = Array(600).fill('palavra').join(' '); // 3 min
    const blocks: ContentBlock[] = [
      { type: 'paragraph', text: words600 },
      { type: 'exercise', title: 't', instructions: 'i' }, // +3 min
    ];
    expect(estimateBlocoMinutes(blocks)).toBe(6);
  });

  it('counts table cells and list items', () => {
    const words200 = Array(200).fill('palavra').join(' ');
    const blocks: ContentBlock[] = [
      { type: 'table', headers: ['a', 'b'], rows: [[words200, '']] },
      { type: 'list', items: [words200] },
    ];
    // 400 words → 2 min, floored to 2
    expect(estimateBlocoMinutes(blocks)).toBe(2);
  });
});

describe('countInteractiveBlocks', () => {
  it('counts each type independently', () => {
    const blocks: ContentBlock[] = [
      { type: 'exercise', title: 'x', instructions: 'y' },
      { type: 'exercise', title: 'x2', instructions: 'y2' },
      { type: 'activity', activity_key: 'k' },
      { type: 'prompt', template: 'p' },
      { type: 'paragraph', text: 'noise' },
    ];
    expect(countInteractiveBlocks(blocks)).toEqual({
      exercises: 2,
      activities: 1,
      prompts: 1,
    });
  });
});
