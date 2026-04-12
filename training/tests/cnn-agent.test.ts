import { describe, it, expect } from 'vitest';
import { CnnAgent } from '../src/cnn-agent.js';
import { createModel, cloneModelWeights, mutateWeights } from '../src/model.js';
import { createInitialState } from 'hyper4-core/game-state.js';
import { getValidActions } from 'hyper4-core/rules.js';
import type { GameState } from 'hyper4-core/types.js';

function makePlayingState(): GameState {
  const state = createInitialState();
  state.status = 'playing';
  state.turnNumber = 1;
  return state;
}

describe('CnnAgent', () => {
  it('returns a valid action from the valid actions list', () => {
    const model = createModel();
    const agent = new CnnAgent(model);
    const state = makePlayingState();
    const validActions = getValidActions(state, 1);

    const action = agent.pickAction(state, 1, validActions);

    expect(action.type).toBe('place');
    const match = validActions.some(
      (a) => JSON.stringify(a) === JSON.stringify(action)
    );
    expect(match).toBe(true);
  });

  it('never returns an invalid action across many calls', () => {
    const model = createModel();
    const agent = new CnnAgent(model);
    const state = makePlayingState();
    const validActions = getValidActions(state, 1);

    for (let i = 0; i < 50; i++) {
      const action = agent.pickAction(state, 1, validActions);
      const match = validActions.some(
        (a) => JSON.stringify(a) === JSON.stringify(action)
      );
      expect(match).toBe(true);
    }
  });

  it('works for different player IDs', () => {
    const model = createModel();
    const agent = new CnnAgent(model);

    for (let pid = 1; pid <= 4; pid++) {
      const state = makePlayingState();
      state.currentPlayer = pid as 1 | 2 | 3 | 4;
      const validActions = getValidActions(state, pid as 1 | 2 | 3 | 4);
      const action = agent.pickAction(state, pid as 1 | 2 | 3 | 4, validActions);
      expect(validActions.some((a) => JSON.stringify(a) === JSON.stringify(action))).toBe(true);
    }
  });

  it('has the name "cnn"', () => {
    const model = createModel();
    const agent = new CnnAgent(model);
    expect(agent.name).toBe('cnn');
  });

  it('remains usable after weights are mutated', () => {
    const model = createModel();
    mutateWeights(model, 0.1);
    const agent = new CnnAgent(model);
    const state = makePlayingState();
    const validActions = getValidActions(state, 1);
    expect(() => agent.pickAction(state, 1, validActions)).not.toThrow();
  });

  it('remains usable after repeated mutations (evolutionary loop)', () => {
    const model = createModel();
    for (let i = 0; i < 5; i++) {
      mutateWeights(model, 0.1);
    }
    const agent = new CnnAgent(model);
    const state = makePlayingState();
    const validActions = getValidActions(state, 1);
    expect(() => agent.pickAction(state, 1, validActions)).not.toThrow();
  });

  it('cloned model is usable', () => {
    const source = createModel();
    const cloned = cloneModelWeights(source);
    const agent = new CnnAgent(cloned);
    const state = makePlayingState();
    const validActions = getValidActions(state, 1);
    expect(() => agent.pickAction(state, 1, validActions)).not.toThrow();
  });

  it('clone + mutate produces a usable model', () => {
    const source = createModel();
    const child = cloneModelWeights(source);
    mutateWeights(child, 0.1);
    const agent = new CnnAgent(child);
    const state = makePlayingState();
    const validActions = getValidActions(state, 1);
    expect(() => agent.pickAction(state, 1, validActions)).not.toThrow();
  });
});
