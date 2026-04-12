import type { Agent } from './agent.js';
import type { GameState, PlayerId, Action } from '../core/types.js';
import { BOARD_SIZE } from '../core/types.js';
import { encodeState, encodeActionIndex, INPUT_PLANES } from './encoding.js';

// Minimal structural type for the TF.js model - avoids a hard dependency
// on @tensorflow/tfjs in this file (the agent code runs in the browser
// where TF.js is loaded dynamically).
export interface TfLayersModel {
  predict(inputs: unknown): { dataSync(): Float32Array | Int32Array | Uint8Array; dispose(): void };
}

export interface TfModule {
  tensor4d(values: number[][][][], shape: [number, number, number, number]): { dispose(): void };
}

/**
 * An Agent that uses a CNN model to select actions.
 * Encodes the state, runs a forward pass, and returns the highest-probability valid action.
 */
export class CnnAgent implements Agent {
  name = 'cnn';
  private model: TfLayersModel;
  private tf: TfModule;

  constructor(model: TfLayersModel, tf: TfModule) {
    this.model = model;
    this.tf = tf;
  }

  pickAction(state: Readonly<GameState>, playerId: PlayerId, validActions: Action[]): Action {
    const encoded = encodeState(state as GameState, playerId);
    const inputTensor = this.tf.tensor4d([encoded], [1, BOARD_SIZE, BOARD_SIZE, INPUT_PLANES]);

    const output = this.model.predict(inputTensor) as { dataSync(): Float32Array; dispose(): void };
    const probs = output.dataSync();

    inputTensor.dispose();
    output.dispose();

    const validIndices = new Set<number>();
    for (const action of validActions) {
      validIndices.add(encodeActionIndex(action));
    }

    let bestIndex = -1;
    let bestProb = -1;
    for (const idx of validIndices) {
      if (probs[idx] > bestProb) {
        bestProb = probs[idx];
        bestIndex = idx;
      }
    }

    if (bestIndex === -1) {
      return validActions[0];
    }

    for (const action of validActions) {
      if (encodeActionIndex(action) === bestIndex) {
        return action;
      }
    }

    return validActions[0];
  }
}
