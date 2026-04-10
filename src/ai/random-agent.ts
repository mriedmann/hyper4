import type { Agent } from './agent.js';

export const randomAgent: Agent = {
  name: 'random',
  pickAction(_state, _playerId, validActions) {
    return validActions[Math.floor(Math.random() * validActions.length)];
  },
};
