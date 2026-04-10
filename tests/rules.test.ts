import { describe, it, expect } from 'vitest';
import { createInitialState } from '../src/core/game-state';
import {
  getValidActions,
  validateAction,
  applyAction,
  checkWin,
  skipTurn,
  getPlayerState,
} from '../src/core/rules';
import { getPlayerPhase } from '../src/core/types';
import type { PlayerId, CellValue, Action, GameState } from '../src/core/types';

function makePlayingState(): GameState {
  const state = createInitialState();
  state.status = 'playing';
  state.turnNumber = 1;
  return state;
}

describe('checkWin', () => {
  function emptyBoard(): CellValue[][] {
    return Array.from({ length: 5 }, () => Array(5).fill(0));
  }

  it('detects horizontal win', () => {
    const board = emptyBoard();
    board[0][0] = 1; board[0][1] = 1; board[0][2] = 1; board[0][3] = 1;
    expect(checkWin(board)).toBe(1);
  });

  it('detects horizontal win offset', () => {
    const board = emptyBoard();
    board[2][1] = 3; board[2][2] = 3; board[2][3] = 3; board[2][4] = 3;
    expect(checkWin(board)).toBe(3);
  });

  it('detects vertical win', () => {
    const board = emptyBoard();
    board[0][2] = 2; board[1][2] = 2; board[2][2] = 2; board[3][2] = 2;
    expect(checkWin(board)).toBe(2);
  });

  it('detects diagonal down-right win', () => {
    const board = emptyBoard();
    board[0][0] = 4; board[1][1] = 4; board[2][2] = 4; board[3][3] = 4;
    expect(checkWin(board)).toBe(4);
  });

  it('detects diagonal down-left win', () => {
    const board = emptyBoard();
    board[0][4] = 1; board[1][3] = 1; board[2][2] = 1; board[3][1] = 1;
    expect(checkWin(board)).toBe(1);
  });

  it('returns null with no winner', () => {
    const board = emptyBoard();
    board[0][0] = 1; board[0][1] = 2; board[0][2] = 1;
    expect(checkWin(board)).toBeNull();
  });

  it('returns null on empty board', () => {
    expect(checkWin(emptyBoard())).toBeNull();
  });
});

describe('getValidActions', () => {
  it('returns all empty cells in placing phase', () => {
    const state = makePlayingState();
    const actions = getValidActions(state, 1);
    expect(actions).toHaveLength(25); // All cells empty
    expect(actions.every(a => a.type === 'place')).toBe(true);
  });

  it('returns fewer cells after some placements', () => {
    const state = makePlayingState();
    state.board[0][0] = 1;
    state.board[0][1] = 2;
    const actions = getValidActions(state, 1);
    expect(actions).toHaveLength(23);
  });

  it('returns move actions in moving phase', () => {
    const state = makePlayingState();
    // Player 1 has 4 pieces
    state.players[0].piecesPlaced = 4;
    state.board[0][0] = 1; state.board[0][1] = 1;
    state.board[1][0] = 1; state.board[1][1] = 1;
    const actions = getValidActions(state, 1);
    expect(actions.every(a => a.type === 'move')).toBe(true);
    // 4 pieces * 21 empty cells = 84 moves
    expect(actions).toHaveLength(4 * 21);
  });
});

describe('validateAction', () => {
  it('rejects action from wrong player', () => {
    const state = makePlayingState();
    expect(validateAction(state, 2, { type: 'place', target: { row: 0, col: 0 } })).toBe(false);
  });

  it('accepts valid placement', () => {
    const state = makePlayingState();
    expect(validateAction(state, 1, { type: 'place', target: { row: 0, col: 0 } })).toBe(true);
  });

  it('rejects placement on occupied cell', () => {
    const state = makePlayingState();
    state.board[0][0] = 2;
    expect(validateAction(state, 1, { type: 'place', target: { row: 0, col: 0 } })).toBe(false);
  });

  it('rejects placement when in moving phase', () => {
    const state = makePlayingState();
    state.players[0].piecesPlaced = 4;
    expect(validateAction(state, 1, { type: 'place', target: { row: 0, col: 0 } })).toBe(false);
  });

  it('rejects move in placing phase', () => {
    const state = makePlayingState();
    state.board[0][0] = 1;
    expect(validateAction(state, 1, {
      type: 'move', from: { row: 0, col: 0 }, target: { row: 1, col: 0 }
    })).toBe(false);
  });

  it('rejects move of other player piece', () => {
    const state = makePlayingState();
    state.players[0].piecesPlaced = 4;
    state.board[0][0] = 2; // Not player 1's piece
    expect(validateAction(state, 1, {
      type: 'move', from: { row: 0, col: 0 }, target: { row: 1, col: 0 }
    })).toBe(false);
  });

  it('accepts valid move', () => {
    const state = makePlayingState();
    state.players[0].piecesPlaced = 4;
    state.board[0][0] = 1;
    state.board[0][1] = 1;
    state.board[1][0] = 1;
    state.board[1][1] = 1;
    expect(validateAction(state, 1, {
      type: 'move', from: { row: 0, col: 0 }, target: { row: 2, col: 2 }
    })).toBe(true);
  });

  it('rejects out of bounds', () => {
    const state = makePlayingState();
    expect(validateAction(state, 1, { type: 'place', target: { row: 5, col: 0 } })).toBe(false);
    expect(validateAction(state, 1, { type: 'place', target: { row: -1, col: 0 } })).toBe(false);
  });
});

describe('applyAction', () => {
  it('places a piece and advances turn', () => {
    const state = makePlayingState();
    const next = applyAction(state, { type: 'place', target: { row: 0, col: 0 } });
    expect(next.board[0][0]).toBe(1);
    expect(next.currentPlayer).toBe(2);
    expect(next.players[0].piecesPlaced).toBe(1);
    expect(next.turnNumber).toBe(2);
  });

  it('moves a piece', () => {
    const state = makePlayingState();
    state.players[0].piecesPlaced = 4;
    state.board[0][0] = 1;
    const next = applyAction(state, { type: 'move', from: { row: 0, col: 0 }, target: { row: 2, col: 2 } });
    expect(next.board[0][0]).toBe(0);
    expect(next.board[2][2]).toBe(1);
  });

  it('detects win on placement', () => {
    const state = makePlayingState();
    state.board[0][0] = 1; state.board[0][1] = 1; state.board[0][2] = 1;
    state.players[0].piecesPlaced = 3;
    const next = applyAction(state, { type: 'place', target: { row: 0, col: 3 } });
    expect(next.winner).toBe(1);
    expect(next.status).toBe('finished');
  });

  it('does not mutate original state', () => {
    const state = makePlayingState();
    const next = applyAction(state, { type: 'place', target: { row: 0, col: 0 } });
    expect(state.board[0][0]).toBe(0);
    expect(state.currentPlayer).toBe(1);
  });
});

describe('skipTurn', () => {
  it('advances to next player without modifying board', () => {
    const state = makePlayingState();
    state.board[0][0] = 1;
    const next = skipTurn(state);
    expect(next.board[0][0]).toBe(1);
    expect(next.currentPlayer).toBe(2);
    expect(next.turnNumber).toBe(2);
  });
});

describe('player phase transitions', () => {
  it('transitions from placing to moving after 4 pieces', () => {
    let state = makePlayingState();
    // Player 1 places 4 pieces (interleaved with other turns)
    for (let i = 0; i < 4; i++) {
      state = applyAction(state, { type: 'place', target: { row: i, col: 0 } });
      // Skip players 2, 3, 4
      state = skipTurn(state);
      state = skipTurn(state);
      state = skipTurn(state);
    }
    const p1 = getPlayerState(state, 1);
    expect(p1.piecesPlaced).toBe(4);
    expect(getPlayerPhase(p1)).toBe('moving');
  });
});
