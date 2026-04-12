import '@tensorflow/tfjs';
import path from 'path';
import { CnnAgent } from './cnn-agent.js';
import { loadModel } from './io.js';
import { GameRunner } from 'hyper4-ai/runner.js';
import { randomAgent } from 'hyper4-ai/random-agent.js';
import { TacticalAgent } from 'hyper4-ai/tactical-agent.js';
import type { Agent } from 'hyper4-ai/agent.js';
import type { PlayerId } from 'hyper4-core/types.js';

const modelDir = path.resolve(import.meta.dirname, '../models/best');
const games = parseInt(process.argv[2] ?? '500', 10);

console.log(`Loading model from ${modelDir}...`);
const model = await loadModel(modelDir);

// Deployed agent: tactical-wrapped CNN (greedy, no temperature)
const cnnDeployed: Agent = new TacticalAgent(new CnnAgent(model));
// Baseline: tactical-random (what a player who only plays obvious tactical moves looks like)
const tacticalRandom: Agent = new TacticalAgent(randomAgent);
// Pure random baseline (for comparison)
const pureRandom: Agent = randomAgent;

function evalVs(opponent: Agent, label: string) {
  const wins = { cnn: 0, other: 0, draws: 0 };
  for (let i = 0; i < games; i++) {
    const slot = (i % 4) as 0 | 1 | 2 | 3;
    const agents: [Agent, Agent, Agent, Agent] = [opponent, opponent, opponent, opponent];
    agents[slot] = cnnDeployed;
    const runner = new GameRunner(agents, 500);
    const result = runner.runGame();
    if (result.winner === ((slot + 1) as PlayerId)) wins.cnn++;
    else if (result.winner === null) wins.draws++;
    else wins.other++;
  }
  const pct = (n: number) => ((n / games) * 100).toFixed(1);
  console.log(`\nvs. ${label} (${games} games):`);
  console.log(`  CNN wins:    ${wins.cnn} (${pct(wins.cnn)}%)`);
  console.log(`  Other wins:  ${wins.other} (${pct(wins.other)}%)`);
  console.log(`  Draws:       ${wins.draws} (${pct(wins.draws)}%)`);
}

evalVs(pureRandom, 'pure random (no tactical)');
evalVs(tacticalRandom, 'tactical random');

console.log(`\nBaseline (single agent vs 3 others): 25%`);

model.dispose();
