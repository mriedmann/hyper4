import { describe, it, expect } from 'vitest';
import { GameRunner } from '../src/ai/runner';
import { randomAgent } from '../src/ai/random-agent';

describe('GameRunner', () => {
  it('runs a single game to completion', () => {
    const runner = new GameRunner([randomAgent, randomAgent, randomAgent, randomAgent]);
    const result = runner.runGame();
    expect(result.turns).toBeGreaterThan(0);
    expect(result.history.length).toBeGreaterThan(0);
    // Game should end with a winner (extremely unlikely to hit maxTurns with random play)
    if (result.winner) {
      expect([1, 2, 3, 4]).toContain(result.winner);
    }
  });

  it('runs a batch of games', () => {
    const runner = new GameRunner([randomAgent, randomAgent, randomAgent, randomAgent]);
    const results = runner.runBatch(100);
    expect(results).toHaveLength(100);

    // All games should terminate (with a winner or draw), not hit maxTurns
    const finished = results.filter(r => r.winner !== null || r.turns < 1000);
    expect(finished.length).toBe(100);
  });

  it('all games terminate within maxTurns', () => {
    const runner = new GameRunner([randomAgent, randomAgent, randomAgent, randomAgent], 500);
    const results = runner.runBatch(50);
    for (const r of results) {
      expect(r.turns).toBeLessThanOrEqual(500);
    }
  });
});
