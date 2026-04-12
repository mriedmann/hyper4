import { GameRunner } from './ai/runner.js';
import { randomAgent } from './ai/random-agent.js';
import { TacticalAgent } from './ai/tactical-agent.js';
import type { Agent } from './ai/agent.js';
import type { PlayerId } from './core/types.js';

const games = parseInt(process.argv[2] ?? '2000', 10);

const tacticalRandom = new TacticalAgent(randomAgent);

function evalMatchup(test: Agent, opponent: Agent, label: string): void {
  const wins = { test: 0, draws: 0, other: 0 };
  const start = performance.now();
  for (let i = 0; i < games; i++) {
    const slot = (i % 4) as 0 | 1 | 2 | 3;
    const agents: [Agent, Agent, Agent, Agent] = [opponent, opponent, opponent, opponent];
    agents[slot] = test;
    const runner = new GameRunner(agents, 500);
    const result = runner.runGame();
    if (result.winner === ((slot + 1) as PlayerId)) wins.test++;
    else if (result.winner === null) wins.draws++;
    else wins.other++;
  }
  const elapsed = ((performance.now() - start) / 1000).toFixed(1);
  const pct = (n: number) => ((n / games) * 100).toFixed(1);
  console.log(`\n${label} (${games} games, ${elapsed}s):`);
  console.log(`  Test wins:   ${wins.test} (${pct(wins.test)}%)`);
  console.log(`  Draws:       ${wins.draws} (${pct(wins.draws)}%)`);
  console.log(`  Other wins:  ${wins.other} (${pct(wins.other)}%)`);
}

evalMatchup(randomAgent, randomAgent, 'pure random vs pure random (baseline = 25%)');
evalMatchup(tacticalRandom, randomAgent, 'tactical-random vs pure random');
evalMatchup(tacticalRandom, tacticalRandom, 'tactical-random vs tactical-random (baseline = 25%)');
