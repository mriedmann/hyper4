import type { Agent } from './agent.js';
import type { GameState, PlayerId, Action } from '../core/types.js';
import { PLAYER_COUNT } from '../core/types.js';
import { applyAction, checkWin, getValidActions, validateAction } from '../core/rules.js';

/**
 * An Agent wrapper that adds one-ply tactical lookahead:
 *   1. If any valid action wins immediately, play it.
 *   2. Otherwise, if any opponent can win on their upcoming turn,
 *      play any action that prevents all of them from winning.
 *   3. Otherwise, delegate to the inner agent.
 *
 * This closes the biggest gap vs. pure policy agents: even a random
 * opponent plays winning moves by chance, but a greedy CNN will miss
 * them whenever its learned policy disagrees.
 */
export class TacticalAgent implements Agent {
  name: string;
  private inner: Agent;

  constructor(inner: Agent) {
    this.inner = inner;
    this.name = `tactical(${inner.name})`;
  }

  pickAction(state: Readonly<GameState>, playerId: PlayerId, validActions: Action[]): Action {
    // 1. Win now if possible
    for (const action of validActions) {
      const next = applyAction(state as GameState, action);
      if (next.winner === playerId) {
        return action;
      }
    }

    // 2. Block any opponent threat on their upcoming turn
    // Find opponents who have a winning move available right now (in the current position)
    const threateningOpponents: PlayerId[] = [];
    for (let offset = 1; offset < PLAYER_COUNT; offset++) {
      const oppId = (((playerId - 1 + offset) % PLAYER_COUNT) + 1) as PlayerId;
      if (hasWinningMove(state as GameState, oppId)) {
        threateningOpponents.push(oppId);
      }
    }

    if (threateningOpponents.length > 0) {
      // An action is "fully blocking" if, after we play it, NONE of the
      // threatening opponents can still win on their upcoming turn.
      // This typically means occupying the cell they need to win on.
      const blockingActions = validActions.filter((action) => {
        const next = applyAction(state as GameState, action);
        return threateningOpponents.every((opp) => !hasWinningMove(next, opp));
      });

      if (blockingActions.length > 0) {
        return this.inner.pickAction(state, playerId, blockingActions);
      }
      // No single-ply block saves us — fall through to inner agent
    }

    // 3. Delegate
    return this.inner.pickAction(state, playerId, validActions);
  }
}

/**
 * Returns true if the given player has any valid action that would win.
 * This simulates "it's this player's turn" — used to detect threats
 * where the player might not be the `currentPlayer` in the state.
 */
function hasWinningMove(state: GameState, playerId: PlayerId): boolean {
  // Temporarily consider state from the given player's perspective
  const simulated: GameState = {
    ...state,
    currentPlayer: playerId,
  };

  const actions = getValidActions(simulated, playerId);
  for (const action of actions) {
    if (!validateAction(simulated, playerId, action)) continue;
    // Simulate placement/move without going through applyAction
    // (applyAction advances turn, we just want win detection)
    const boardCopy = state.board.map((row) => row.slice());
    if (action.type === 'place') {
      boardCopy[action.target.row][action.target.col] = playerId;
    } else {
      boardCopy[action.from.row][action.from.col] = 0;
      boardCopy[action.target.row][action.target.col] = playerId;
    }
    if (checkWin(boardCopy) === playerId) return true;
  }
  return false;
}
