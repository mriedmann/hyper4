import { describe, it, expect } from 'vitest';
import { TacticalAgent } from '../src/ai/tactical-agent';
import { randomAgent } from '../src/ai/random-agent';
import { createInitialState } from '../src/core/game-state';
import { getValidActions } from '../src/core/rules';
import type { GameState, Action, PlayerId } from '../src/core/types';
import type { Agent } from '../src/ai/agent';

function makePlayingState(): GameState {
  const state = createInitialState();
  state.status = 'playing';
  state.turnNumber = 1;
  return state;
}

// Stub agent that returns a preferred action if it's in the valid list,
// otherwise falls back to the first valid action. Real agents (random,
// CNN) always pick from the validActions argument, so the stub mirrors
// that contract.
function makeStubAgent(preferred: Action): Agent {
  return {
    name: 'stub',
    pickAction: (_state, _pid, validActions) => {
      const match = validActions.find((a) => JSON.stringify(a) === JSON.stringify(preferred));
      return match ?? validActions[0];
    },
  };
}

describe('TacticalAgent', () => {
  it('plays the winning move when one exists (placement)', () => {
    const state = makePlayingState();
    // Player 1 has 3 in a row, can win at (0,3)
    state.board[0][0] = 1;
    state.board[0][1] = 1;
    state.board[0][2] = 1;
    state.players[0].piecesPlaced = 3;
    state.currentPlayer = 1;

    const validActions = getValidActions(state, 1);
    const agent = new TacticalAgent(makeStubAgent({ type: 'place', target: { row: 4, col: 4 } }));
    const action = agent.pickAction(state, 1, validActions);

    expect(action).toEqual({ type: 'place', target: { row: 0, col: 3 } });
  });

  it('plays the winning move when one exists (move)', () => {
    const state = makePlayingState();
    // Player 1 has pieces that can be moved into a winning line
    state.players[0].piecesPlaced = 4;
    state.board[0][0] = 1;
    state.board[0][1] = 1;
    state.board[0][2] = 1;
    state.board[4][4] = 1; // spare piece that can move to (0,3)
    state.currentPlayer = 1;

    const validActions = getValidActions(state, 1);
    const stubAction: Action = { type: 'move', from: { row: 4, col: 4 }, target: { row: 3, col: 3 } };
    const agent = new TacticalAgent(makeStubAgent(stubAction));
    const action = agent.pickAction(state, 1, validActions);

    expect(action.type).toBe('move');
    if (action.type === 'move') {
      expect(action.target).toEqual({ row: 0, col: 3 });
    }
  });

  it('blocks the next player when they have a winning move', () => {
    const state = makePlayingState();
    // Player 2 will win next by placing at (0,3)
    state.board[0][0] = 2;
    state.board[0][1] = 2;
    state.board[0][2] = 2;
    state.players[1].piecesPlaced = 3;
    // Player 1 has to play — should block at (0,3)
    state.currentPlayer = 1;

    const validActions = getValidActions(state, 1);
    // Stub would play somewhere else
    const agent = new TacticalAgent(makeStubAgent({ type: 'place', target: { row: 4, col: 4 } }));
    const action = agent.pickAction(state, 1, validActions);

    expect(action).toEqual({ type: 'place', target: { row: 0, col: 3 } });
  });

  it('blocks a future player (not just the next one) when they can win', () => {
    const state = makePlayingState();
    // Player 3 will win on their upcoming turn
    state.board[0][0] = 3;
    state.board[0][1] = 3;
    state.board[0][2] = 3;
    state.players[2].piecesPlaced = 3;
    // Player 1 plays — should block at (0,3) even though player 2 is next
    state.currentPlayer = 1;

    const validActions = getValidActions(state, 1);
    const agent = new TacticalAgent(makeStubAgent({ type: 'place', target: { row: 4, col: 4 } }));
    const action = agent.pickAction(state, 1, validActions);

    expect(action).toEqual({ type: 'place', target: { row: 0, col: 3 } });
  });

  it('prefers winning over blocking', () => {
    const state = makePlayingState();
    // Player 1 can win at (0,3)
    state.board[0][0] = 1;
    state.board[0][1] = 1;
    state.board[0][2] = 1;
    state.players[0].piecesPlaced = 3;
    // Player 2 could also win at (1,3) — but player 1 goes first
    state.board[1][0] = 2;
    state.board[1][1] = 2;
    state.board[1][2] = 2;
    state.players[1].piecesPlaced = 3;
    state.currentPlayer = 1;

    const validActions = getValidActions(state, 1);
    const agent = new TacticalAgent(makeStubAgent({ type: 'place', target: { row: 4, col: 4 } }));
    const action = agent.pickAction(state, 1, validActions);

    expect(action).toEqual({ type: 'place', target: { row: 0, col: 3 } });
  });

  it('delegates to inner agent when no tactical move exists', () => {
    const state = makePlayingState();
    const validActions = getValidActions(state, 1);
    const stubAction: Action = { type: 'place', target: { row: 2, col: 2 } };
    const agent = new TacticalAgent(makeStubAgent(stubAction));
    const action = agent.pickAction(state, 1, validActions);

    expect(action).toEqual(stubAction);
  });

  it('returns valid actions when wrapping random agent', () => {
    const state = makePlayingState();
    const validActions = getValidActions(state, 1);
    const agent = new TacticalAgent(randomAgent);

    for (let i = 0; i < 20; i++) {
      const action = agent.pickAction(state, 1, validActions);
      const match = validActions.some((a) => JSON.stringify(a) === JSON.stringify(action));
      expect(match).toBe(true);
    }
  });

  it('considers moving phase when blocking', () => {
    const state = makePlayingState();
    // Player 1 is in moving phase
    state.players[0].piecesPlaced = 4;
    state.board[2][0] = 1;
    state.board[2][1] = 1;
    state.board[2][2] = 1;
    state.board[2][3] = 1; // 4 in a row but row is already taken... wait
    state.board[2][4] = 0;
    // Actually player 1 already has 4 in a row here - that'd be a win.
    // Let me redo: player 1 has 3 in a column + a movable spare
    state.board[2][0] = 0; state.board[2][1] = 0; state.board[2][2] = 0; state.board[2][3] = 0;
    state.board[0][0] = 1;
    state.board[1][0] = 1;
    state.board[2][0] = 1;
    state.board[4][4] = 1; // spare piece
    // moving it to (3,0) wins
    state.currentPlayer = 1;

    const validActions = getValidActions(state, 1);
    const agent = new TacticalAgent(makeStubAgent({ type: 'move', from: { row: 4, col: 4 }, target: { row: 1, col: 1 } }));
    const action = agent.pickAction(state, 1, validActions);

    expect(action.type).toBe('move');
    if (action.type === 'move') {
      expect(action.target).toEqual({ row: 3, col: 0 });
    }
  });
});
