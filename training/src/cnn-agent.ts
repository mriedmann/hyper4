import * as tf from '@tensorflow/tfjs';
import type { Agent } from 'hyper4-ai/agent.js';
import type { GameState, PlayerId, Action } from 'hyper4-core/types.js';
import { BOARD_SIZE } from 'hyper4-core/types.js';
import { encodeState, encodeActionIndex, INPUT_PLANES } from './encoding.js';

export interface CnnAgentOptions {
  /**
   * Sampling temperature for training-time exploration.
   *  - undefined or 0: greedy argmax (deterministic; used at deploy time)
   *  - > 0: softmax-sample over valid actions, scaled by 1/temperature
   *    (higher temperature = more exploration)
   */
  temperature?: number;
}

/**
 * An Agent that uses a CNN model to select actions.
 * Encodes the state, runs a forward pass, masks invalid actions,
 * and either returns the highest-probability valid action (greedy)
 * or samples from a temperature-softmax distribution (exploration).
 */
export class CnnAgent implements Agent {
  name: string;
  private model: tf.LayersModel;
  private temperature: number;

  constructor(model: tf.LayersModel, options: CnnAgentOptions = {}) {
    this.model = model;
    this.temperature = options.temperature ?? 0;
    this.name = this.temperature > 0 ? `cnn(T=${this.temperature})` : 'cnn';
  }

  pickAction(state: Readonly<GameState>, playerId: PlayerId, validActions: Action[]): Action {
    const encoded = encodeState(state as GameState, playerId);
    const inputTensor = tf.tensor4d([encoded], [1, BOARD_SIZE, BOARD_SIZE, INPUT_PLANES]);

    const output = this.model.predict(inputTensor) as tf.Tensor;
    const probs = output.dataSync() as Float32Array;

    inputTensor.dispose();
    output.dispose();

    // Map each valid action to its score
    const validScores: { action: Action; score: number }[] = validActions.map((action) => ({
      action,
      score: probs[encodeActionIndex(action)],
    }));

    if (validScores.length === 0) {
      return validActions[0];
    }

    if (this.temperature > 0) {
      return this.sampleSoftmax(validScores);
    }
    return this.argmax(validScores);
  }

  private argmax(scored: { action: Action; score: number }[]): Action {
    let best = scored[0];
    for (let i = 1; i < scored.length; i++) {
      if (scored[i].score > best.score) best = scored[i];
    }
    return best.action;
  }

  private sampleSoftmax(scored: { action: Action; score: number }[]): Action {
    // Temperature softmax: p_i = exp(score_i / T) / sum(exp(score_j / T))
    const invT = 1 / this.temperature;
    // Numerical stability: subtract max before exp
    let maxScore = -Infinity;
    for (const s of scored) if (s.score > maxScore) maxScore = s.score;

    let sum = 0;
    const expScores = scored.map((s) => {
      const e = Math.exp((s.score - maxScore) * invT);
      sum += e;
      return e;
    });

    // Sample
    let r = Math.random() * sum;
    for (let i = 0; i < scored.length; i++) {
      r -= expScores[i];
      if (r <= 0) return scored[i].action;
    }
    return scored[scored.length - 1].action;
  }
}
