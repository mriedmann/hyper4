import { GameRunner } from './ai/runner.js';
import { randomAgent } from './ai/random-agent.js';
import type { PlayerId } from './core/types.js';

const count = parseInt(process.argv[2] || '1000', 10);
console.log(`Running ${count} games with 4 random agents...`);

const runner = new GameRunner([randomAgent, randomAgent, randomAgent, randomAgent]);
const start = performance.now();
const results = runner.runBatch(count);
const elapsed = performance.now() - start;

const wins: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, draw: 0 };
let totalTurns = 0;

for (const r of results) {
  if (r.winner) {
    wins[String(r.winner)]++;
  } else {
    wins['draw']++;
  }
  totalTurns += r.turns;
}

console.log(`\nCompleted in ${elapsed.toFixed(0)}ms (${(count / elapsed * 1000).toFixed(0)} games/sec)`);
console.log(`Average turns: ${(totalTurns / count).toFixed(1)}`);
console.log(`\nResults:`);
for (let i = 1; i <= 4; i++) {
  const w = wins[String(i)];
  console.log(`  Player ${i}: ${w} wins (${(w / count * 100).toFixed(1)}%)`);
}
console.log(`  Draws: ${wins['draw']} (${(wins['draw'] / count * 100).toFixed(1)}%)`);
