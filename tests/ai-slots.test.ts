import { describe, it, expect } from 'vitest';
import { computeAiSlots } from '../src/net/ai-slots';
import type { PlayerId } from '../src/core/types';

describe('computeAiSlots', () => {
  it('returns empty set when all 4 slots are human', () => {
    const connected = new Set<PlayerId>([1, 2, 3, 4]);
    expect(computeAiSlots(connected)).toEqual(new Set());
  });

  it('returns {2, 3, 4} for solo play (only host connected)', () => {
    const connected = new Set<PlayerId>([1]);
    expect(computeAiSlots(connected)).toEqual(new Set([2, 3, 4]));
  });

  it('returns {3, 4} when two humans are connected', () => {
    const connected = new Set<PlayerId>([1, 2]);
    expect(computeAiSlots(connected)).toEqual(new Set([3, 4]));
  });

  it('returns {2, 4} when host + player 3 only', () => {
    const connected = new Set<PlayerId>([1, 3]);
    expect(computeAiSlots(connected)).toEqual(new Set([2, 4]));
  });

  it('always assigns the host (player 1) to human', () => {
    // Even if caller passes an empty set, host is always human
    const connected = new Set<PlayerId>();
    const ai = computeAiSlots(connected);
    expect(ai.has(1)).toBe(false);
  });
});
