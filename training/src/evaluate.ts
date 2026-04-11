import '@tensorflow/tfjs';
import path from 'path';
import { CnnAgent } from './cnn-agent.js';
import { loadModel } from './io.js';
import { GameRunner } from 'hyper4-ai/runner.js';
import { randomAgent } from 'hyper4-ai/random-agent.js';
import type { PlayerId } from 'hyper4-core/types.js';

const modelDir = path.resolve(import.meta.dirname, '../models/best');
const games = parseInt(process.argv[2] ?? '500', 10);

console.log(`Loading model from ${modelDir}...`);
const model = await loadModel(modelDir);
const cnnAgent = new CnnAgent(model);

console.log(`Evaluating over ${games} games...\n`);

const wins: Record<string, number> = { cnn: 0, random: 0 };

for (let i = 0; i < games; i++) {
  const slot = i % 4;
  const agents: [typeof randomAgent, typeof randomAgent, typeof randomAgent, typeof randomAgent] = [
    randomAgent, randomAgent, randomAgent, randomAgent,
  ];
  agents[slot] = cnnAgent;

  const runner = new GameRunner(agents, 500);
  const result = runner.runGame();

  if (result.winner === (slot + 1) as PlayerId) {
    wins['cnn']++;
  } else if (result.winner !== null) {
    wins['random']++;
  }
}

const cnnRate = ((wins['cnn'] / games) * 100).toFixed(1);
const randomRate = ((wins['random'] / games) * 100).toFixed(1);
const drawRate = (((games - wins['cnn'] - wins['random']) / games) * 100).toFixed(1);

console.log('Results:');
console.log(`  CNN wins:    ${wins['cnn']} (${cnnRate}%)`);
console.log(`  Random wins: ${wins['random']} (${randomRate}%)`);
console.log(`  Draws:       ${games - wins['cnn'] - wins['random']} (${drawRate}%)`);
console.log(`\nBaseline (random 4-player): 25%`);
console.log(`CNN performance: ${cnnRate}%`);

model.dispose();
