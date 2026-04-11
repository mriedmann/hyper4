import '@tensorflow/tfjs';
import path from 'path';
import { evolve, DEFAULT_CONFIG } from './evolve.js';
import { saveModel } from './io.js';
import type { EvolveConfig } from './evolve.js';

const config: EvolveConfig = {
  ...DEFAULT_CONFIG,
  populationSize: parseInt(process.env.POPULATION ?? '20', 10),
  generations: parseInt(process.env.GENERATIONS ?? '100', 10),
  gamesPerEval: parseInt(process.env.GAMES_PER_EVAL ?? '50', 10),
  sigma: parseFloat(process.env.SIGMA ?? '0.1'),
  topK: parseInt(process.env.TOP_K ?? '5', 10),
};

console.log('Hyper4 CNN Training');
console.log('===================');
console.log(`Population: ${config.populationSize}`);
console.log(`Generations: ${config.generations}`);
console.log(`Games/eval: ${config.gamesPerEval}`);
console.log(`Sigma: ${config.sigma}`);
console.log(`Top K: ${config.topK}`);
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
