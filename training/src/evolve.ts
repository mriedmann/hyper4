import * as tf from '@tensorflow/tfjs';
import { createModel, cloneModelWeights, mutateWeights } from './model.js';
import { CnnAgent } from './cnn-agent.js';
import { GameRunner } from 'hyper4-ai/runner.js';
import { randomAgent } from 'hyper4-ai/random-agent.js';
import type { Agent } from 'hyper4-ai/agent.js';

export interface EvolveConfig {
  populationSize: number;
  gamesPerEval: number;
  generations: number;
  sigma: number;
  topK: number;
}

export const DEFAULT_CONFIG: EvolveConfig = {
  populationSize: 20,
  gamesPerEval: 50,
  generations: 100,
  sigma: 0.1,
  topK: 5,
};

interface ScoredAgent {
  model: tf.LayersModel;
  wins: number;
  winRate: number;
}

/**
 * Evaluate a single CNN agent by playing it against random agents
 * and other population members.
 */
function evaluateAgent(
  model: tf.LayersModel,
  opponents: Agent[],
  gamesPerEval: number,
): number {
  const agent = new CnnAgent(model);
  let wins = 0;

  for (let i = 0; i < gamesPerEval; i++) {
    // Place the CNN agent in a random player slot
    const slot = i % 4;
    const agents: [Agent, Agent, Agent, Agent] = [
      randomAgent, randomAgent, randomAgent, randomAgent,
    ];
    agents[slot] = agent;

    // Occasionally use a population member as opponent
    if (opponents.length > 0 && i % 3 === 0) {
      const oppSlot = (slot + 1) % 4;
      agents[oppSlot] = opponents[Math.floor(Math.random() * opponents.length)];
    }

    const runner = new GameRunner(agents, 500);
    const result = runner.runGame();
    if (result.winner === (slot + 1) as 1 | 2 | 3 | 4) {
      wins++;
    }
  }

  return wins;
}

/**
 * Run the evolutionary training loop.
 */
export async function evolve(
  config: EvolveConfig = DEFAULT_CONFIG,
  onGeneration?: (gen: number, bestWinRate: number, avgWinRate: number) => void,
): Promise<tf.LayersModel> {
  // Initialize population with random weights
  let population: tf.LayersModel[] = [];
  for (let i = 0; i < config.populationSize; i++) {
    population.push(createModel());
  }

  let bestModel: tf.LayersModel = cloneModelWeights(population[0]);
  let bestWinRate = 0;

  for (let gen = 0; gen < config.generations; gen++) {
    // Build opponent pool from current population CNN agents
    const opponents: Agent[] = population.map((m) => new CnnAgent(m));

    // Evaluate all agents
    const scored: ScoredAgent[] = population.map((model) => {
      const wins = evaluateAgent(model, opponents, config.gamesPerEval);
      return { model, wins, winRate: wins / config.gamesPerEval };
    });

    // Sort by fitness (win rate)
    scored.sort((a, b) => b.winRate - a.winRate);

    const genBestRate = scored[0].winRate;
    const genAvgRate = scored.reduce((s, a) => s + a.winRate, 0) / scored.length;

    if (genBestRate > bestWinRate) {
      bestModel.dispose();
      bestModel = cloneModelWeights(scored[0].model);
      bestWinRate = genBestRate;
    }

    onGeneration?.(gen, genBestRate, genAvgRate);

    // Last generation — skip mutation
    if (gen === config.generations - 1) break;

    // Select top K
    const survivors = scored.slice(0, config.topK);

    // Dispose non-survivor models
    for (let i = config.topK; i < scored.length; i++) {
      scored[i].model.dispose();
    }

    // Create next generation via mutation
    const nextPop: tf.LayersModel[] = [];

    // Keep survivors as-is
    for (const s of survivors) {
      nextPop.push(s.model);
    }

    // Fill remaining slots with mutated clones of survivors
    while (nextPop.length < config.populationSize) {
      const parent = survivors[Math.floor(Math.random() * survivors.length)].model;
      const child = cloneModelWeights(parent);
      mutateWeights(child, config.sigma);
      nextPop.push(child);
    }

    population = nextPop;
  }

  // Dispose final population
  for (const m of population) {
    m.dispose();
  }

  return bestModel;
}
