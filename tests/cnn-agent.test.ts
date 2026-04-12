import { describe, it, expect } from 'vitest';
import { CnnAgent } from '../src/ai/cnn-agent';
import type { TfLayersModel, TfModule } from '../src/ai/cnn-agent';
import { createInitialState } from '../src/core/game-state';
import { getValidActions } from '../src/core/rules';
import { encodeActionIndex, ACTION_SPACE_SIZE } from '../src/ai/encoding';
import type { GameState, Action } from '../src/core/types';

function makePlayingState(): GameState {
  const state = createInitialState();
  state.status = 'playing';
  state.turnNumber = 1;
  return state;
}

/**
 * Fake TF module/model that returns a deterministic probability
 * distribution where the first valid-looking place action gets the
 * highest score. Lets us verify CnnAgent picks valid actions without
 * pulling in TensorFlow.js for unit tests.
 */
function makeFakeTf(scoreByIndex: (idx: number) => number): { tf: TfModule; model: TfLayersModel } {
  let disposed = 0;
  const tf: TfModule = {
    tensor4d: (_values, _shape) => ({ dispose: () => { disposed++; } }),
  };
  const model: TfLayersModel = {
    predict: (_inputs) => {
      const probs = new Float32Array(ACTION_SPACE_SIZE);
      for (let i = 0; i < ACTION_SPACE_SIZE; i++) {
        probs[i] = scoreByIndex(i);
      }
      return {
        dataSync: () => probs,
        dispose: () => { disposed++; },
      };
    },
  };
  return { tf, model };
}

describe('CnnAgent (browser layer)', () => {
  it('returns a valid action from the valid actions list', () => {
    const { tf, model } = makeFakeTf(() => Math.random());
    const agent = new CnnAgent(model, tf);
    const state = makePlayingState();
    const valid = getValidActions(state, 1);
    const action = agent.pickAction(state, 1, valid);
    expect(valid.some((a) => JSON.stringify(a) === JSON.stringify(action))).toBe(true);
  });

  it('picks the highest-scoring valid action', () => {
    const state = makePlayingState();
    const valid = getValidActions(state, 1);
    // Pick one valid action and boost its score to the maximum
    const target: Action = valid[7];
    const targetIdx = encodeActionIndex(target);
    const { tf, model } = makeFakeTf((i) => (i === targetIdx ? 1 : 0));
    const agent = new CnnAgent(model, tf);
    const picked = agent.pickAction(state, 1, valid);
    expect(picked).toEqual(target);
  });

  it('ignores invalid action indices even if they have the highest score', () => {
    const state = makePlayingState();
    state.board[2][2] = 1; // Make (2,2) an invalid target for a place
    const valid = getValidActions(state, 1);
    const invalidIdx = 2 * 5 + 2; // index for place (2,2)
    // Boost the invalid index — agent should still return a valid action
    const { tf, model } = makeFakeTf((i) => (i === invalidIdx ? 1 : 0.1));
    const agent = new CnnAgent(model, tf);
    const picked = agent.pickAction(state, 1, valid);
    expect(valid.some((a) => JSON.stringify(a) === JSON.stringify(picked))).toBe(true);
    if (picked.type === 'place') {
      expect(picked.target.row === 2 && picked.target.col === 2).toBe(false);
    }
  });
});
