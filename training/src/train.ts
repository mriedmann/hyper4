import '@tensorflow/tfjs';
import path from 'path';
import { evolve, DEFAULT_CONFIG } from './evolve.js';
import { saveModel } from './io.js';
import type { EvolveConfig } from './evolve.js';

const config: EvolveConfig = {
  ...DEFAULT_CONFIG,
  populationSize: parseInt(process.env.POPULATION ?? String(DEFAULT_CONFIG.populationSize), 10),
  generations: parseInt(process.env.GENERATIONS ?? String(DEFAULT_CONFIG.generations), 10),
  gamesPerEval: parseInt(process.env.GAMES_PER_EVAL ?? String(DEFAULT_CONFIG.gamesPerEval), 10),
  sigma: parseFloat(process.env.SIGMA ?? String(DEFAULT_CONFIG.sigma)),
  topK: parseInt(process.env.TOP_K ?? String(DEFAULT_CONFIG.topK), 10),
  temperature: parseFloat(process.env.TEMPERATURE ?? String(DEFAULT_CONFIG.temperature)),
  drawReward: parseFloat(process.env.DRAW_REWARD ?? String(DEFAULT_CONFIG.drawReward)),
};

console.log('Hyper4 CNN Training');
console.log('===================');
console.log(`Population:  ${config.populationSize}`);
console.log(`Generations: ${config.generations}`);
console.log(`Games/eval:  ${config.gamesPerEval}`);
console.log(`Sigma:       ${config.sigma}`);
console.log(`Top K:       ${config.topK}`);
console.log(`Temperature: ${config.temperature}`);
console.log(`Draw reward: ${config.drawReward}`);
console.log();

const start = performance.now();

const bestModel = await evolve(config, (gen, bestRate, avgRate) => {
  const elapsed = ((performance.now() - start) / 1000).toFixed(1);
  console.log(
    `Gen ${String(gen + 1).padStart(3)} | ` +
    `Best: ${(bestRate * 100).toFixed(1)}% | ` +
    `Avg: ${(avgRate * 100).toFixed(1)}% | ` +
    `${elapsed}s`
  );
});

const modelDir = path.resolve(import.meta.dirname, '../models/best');
await saveModel(bestModel, modelDir);
console.log(`\nModel saved to ${modelDir}`);

bestModel.dispose();
