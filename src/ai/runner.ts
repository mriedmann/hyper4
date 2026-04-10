import type { Agent } from './agent.js';
import type { PlayerId, Action } from '../core/types.js';
import { createInitialState } from '../core/game-state.js';
import { getValidActions, applyAction, skipTurn } from '../core/rules.js';

export interface GameResult {
  winner: PlayerId | null;
  turns: number;
  history: { playerId: PlayerId; action: Action | null }[];
}

export class GameRunner {
  private agents: Agent[];
  private maxTurns: number;

  constructor(agents: [Agent, Agent, Agent, Agent], maxTurns = 1000) {
    this.agents = agents;
    this.maxTurns = maxTurns;
  }

  runGame(): GameResult {
    let state = createInitialState();
    state.status = 'playing';
    state.turnNumber = 1;

    const history: GameResult['history'] = [];

    while (state.status === 'playing' && state.turnNumber <= this.maxTurns) {
      const playerId = state.currentPlayer;
      const agent = this.agents[playerId - 1];
      const validActions = getValidActions(state, playerId);

      if (validActions.length === 0) {
        history.push({ playerId, action: null });
        state = skipTurn(state);
        continue;
      }

      const action = agent.pickAction(state, playerId, validActions);
      history.push({ playerId, action });
      state = applyAction(state, action);
    }

    return {
      winner: state.winner,
      turns: state.turnNumber - 1,
      history,
    };
  }

  runBatch(n: number): GameResult[] {
    const results: GameResult[] = [];
    for (let i = 0; i < n; i++) {
      results.push(this.runGame());
    }
    return results;
  }
}
