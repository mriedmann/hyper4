import * as tf from '@tensorflow/tfjs';
import { createModel, cloneModelWeights, mutateWeights } from './model.js';
import { CnnAgent } from './cnn-agent.js';
import { GameRunner } from 'hyper4-ai/runner.js';
import { randomAgent } from 'hyper4-ai/random-agent.js';
import { TacticalAgent } from 'hyper4-ai/tactical-agent.js';
import type { Agent } from 'hyper4-ai/agent.js';
import type { PlayerId } from 'hyper4-core/types.js';

export interface EvolveConfig {
  populationSize: number;
  gamesPerEval: number;
  generations: number;
  sigma: number;
  topK: number;
  /** Temperature for softmax sampling during training (0 = greedy). */
  temperature: number;
  /** Fitness for a draw (wins are worth 1.0, losses 0.0). */
  drawReward: number;
}

export const DEFAULT_CONFIG: EvolveConfig = {
  populationSize: 20,
  gamesPerEval: 100,
  generations: 100,
  sigma: 0.1,
  topK: 5,
  temperature: 0.3,
  drawReward: 0.25,
};

interface ScoredAgent {
  model: tf.LayersModel;
  fitness: number;
}

/**
 * Wrap a CNN model in the tactical layer so training matches deployment.
 */
function makeTrainingAgent(model: tf.LayersModel, temperature: number): Agent {
  const cnn = new CnnAgent(model, { temperature });
  return new TacticalAgent(cnn);
}

/**
 * Baseline opponent: tactical-random. This is what a "plays-the-obvious-moves"
 * opponent looks like and is the floor our CNN must beat.
 */
const tacticalRandom: Agent = new TacticalAgent(randomAgent);

/**
 * Evaluate a single CNN agent. Shaped fitness:
 *   win = 1.0, draw = drawReward, loss = 0.
 * The agent is placed in each of the 4 slots to average out position bias.
 * Most opponents are tactical-random; a fraction are current-population
 * peers so the CNN is trained against its own weight space.
 */
function evaluateAgent(
  model: tf.LayersModel,
  opponents: Agent[],
  config: EvolveConfig,
): number {
  const agent = makeTrainingAgent(model, config.temperature);
  let score = 0;

  for (let i = 0; i < config.gamesPerEval; i++) {
    const slot = (i % 4) as 0 | 1 | 2 | 3;
    const agents: [Agent, Agent, Agent, Agent] = [
      tacticalRandom, tacticalRandom, tacticalRandom, tacticalRandom,
    ];
    agents[slot] = agent;

    // 1-in-3 chance of replacing one opponent with a population peer
    if (opponents.length > 0 && i % 3 === 0) {
      const oppSlot = ((slot + 1) % 4) as 0 | 1 | 2 | 3;
      agents[oppSlot] = opponents[Math.floor(Math.random() * opponents.length)];
    }

    const runner = new GameRunner(agents, 500);
    const result = runner.runGame();
    const myPlayerId = (slot + 1) as PlayerId;

    if (result.winner === myPlayerId) {
      score += 1;
    } else if (result.winner === null) {
      score += config.drawReward;
    }
  }

  return score / config.gamesPerEval;
}

/**
 * Run the evolutionary training loop.
 *
 * Key improvements over a naive ES:
 *   - Agents are wrapped in TacticalAgent during training so the CNN
 *     learns to complement tactical play, not duplicate it.
 *   - Shaped fitness rewards draws, so agents seek safer positions when
 *     winning isn't possible.
 *   - Softmax temperature sampling during training breaks out of local
 *     optima.
 *   - Elitism preserves the best-ever agent across generations; it is
 *     re-evaluated each generation so its fitness doesn't grow stale.
 */
export async function evolve(
  config: EvolveConfig = DEFAULT_CONFIG,
  onGeneration?: (gen: number, bestFitness: number, avgFitness: number) => void,
): Promise<tf.LayersModel> {
  let population: tf.LayersModel[] = [];
  for (let i = 0; i < config.populationSize; i++) {
    population.push(createModel());
  }

  // Elite: best-ever model across all generations
  let elite: tf.LayersModel = cloneModelWeights(population[0]);
  let eliteFitness = -Infinity;

  for (let gen = 0; gen < config.generations; gen++) {
    const opponents: Agent[] = population.map((m) => makeTrainingAgent(m, config.temperature));

    // Evaluate population + elite (elite re-evaluated so its fitness stays fresh)
    const scored: ScoredAgent[] = population.map((model) => ({
      model,
      fitness: evaluateAgent(model, opponents, config),
    }));
    const eliteScore = evaluateAgent(elite, opponents, config);

    scored.sort((a, b) => b.fitness - a.fitness);

    const genBest = scored[0].fitness;
    const genAvg = scored.reduce((s, a) => s + a.fitness, 0) / scored.length;

    // Update elite if current best is better OR elite fitness has dropped
    // (the latter guards against the elite getting stale if the opponent pool
    // has drifted)
    if (genBest > eliteScore) {
      elite.dispose();
      elite = cloneModelWeights(scored[0].model);
      eliteFitness = genBest;
    } else {
      eliteFitness = eliteScore;
    }

    onGeneration?.(gen, Math.max(genBest, eliteFitness), genAvg);

    if (gen === config.generations - 1) break;

    // Selection + mutation
    const survivors = scored.slice(0, config.topK);
    for (let i = config.topK; i < scored.length; i++) {
      scored[i].model.dispose();
    }

    const nextPop: tf.LayersModel[] = survivors.map((s) => s.model);

    // Always carry the elite into the next generation (don't mutate it)
    nextPop.push(cloneModelWeights(elite));

    while (nextPop.length < config.populationSize) {
      const parent = survivors[Math.floor(Math.random() * survivors.length)].model;
      const child = cloneModelWeights(parent);
      mutateWeights(child, config.sigma);
      nextPop.push(child);
    }

    population = nextPop;
  }

  for (const m of population) m.dispose();
  return elite;
}
