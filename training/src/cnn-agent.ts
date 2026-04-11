import * as tf from '@tensorflow/tfjs';
import type { Agent } from 'hyper4-ai/agent.js';
import type { GameState, PlayerId, Action } from 'hyper4-core/types.js';
import { BOARD_SIZE } from 'hyper4-core/types.js';
import { encodeState, encodeActionIndex, ACTION_SPACE_SIZE } from './encoding.js';

/**
 * An Agent that uses a CNN model to select actions.
 * Encodes the state, runs a forward pass, masks invalid actions,
 * and returns the highest-probability valid action.
 */
export class CnnAgent implements Agent {
  name = 'cnn';
  private model: tf.LayersModel;

  constructor(model: tf.LayersModel) {
    this.model = model;
  }

  pickAction(state: Readonly<GameState>, playerId: PlayerId, validActions: Action[]): Action {
    // Encode state as tensor [1, 5, 5, 5] (batch of 1)
    const encoded = encodeState(state as GameState, playerId);
    const inputTensor = tf.tensor4d([encoded], [1, BOARD_SIZE, BOARD_SIZE, 5]);

    // Forward pass
    const output = this.model.predict(inputTensor) as tf.Tensor;
    const probs = output.dataSync() as Float32Array;

    inputTensor.dispose();
    output.dispose();

    // Build a set of valid action indices for fast lookup
    const validIndices = new Set<number>();
    for (const action of validActions) {
      validIndices.add(encodeActionIndex(action));
    }

    // Find the valid action with the highest probability
    let bestIndex = -1;
    let bestProb = -1;

    for (const idx of validIndices) {
      if (probs[idx] > bestProb) {
        bestProb = probs[idx];
        bestIndex = idx;
      }
    }

    // Fallback: if something went wrong, pick first valid action
    if (bestIndex === -1) {
      return validActions[0];
    }

    // Return the matching action from validActions (not decoded, to preserve exact object)
    for (const action of validActions) {
      if (encodeActionIndex(action) === bestIndex) {
        return action;
      }
    }

    return validActions[0];
  }
}
