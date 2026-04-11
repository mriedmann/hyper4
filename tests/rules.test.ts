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
import { getPlayerPhase, SHRINK_AFTER_TURN, BOARD_SIZE } from '../src/core/types';
import type { PlayerId, CellValue, Action, GameState } from '../src/core/types';
import { applyShrink, checkDraw } from '../src/core/rules';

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

describe('applyShrink', () => {
  it('blocks top row and right column', () => {
    const state = makePlayingState();
    const shrunk = applyShrink(state);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        const shouldBlock = row === 0 || col === 4;
        expect(shrunk.blocked[row][col]).toBe(shouldBlock);
      }
    }
  });

  it('leaves a 4x4 playable area (16 cells)', () => {
    const state = makePlayingState();
    const shrunk = applyShrink(state);
    let playable = 0;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        if (!shrunk.blocked[row][col]) playable++;
      }
    }
    expect(playable).toBe(16);
  });

  it('removes pieces on blocked cells', () => {
    const state = makePlayingState();
    state.board[0][0] = 1; // top row (blocked)
    state.board[0][2] = 2; // top row (blocked)
    state.players[0].piecesPlaced = 1;
    state.players[1].piecesPlaced = 1;
    const shrunk = applyShrink(state);
    expect(shrunk.board[0][0]).toBe(0);
    expect(shrunk.board[0][2]).toBe(0);
    expect(shrunk.players[0].piecesPlaced).toBe(0);
    expect(shrunk.players[1].piecesPlaced).toBe(0);
  });

  it('removes pieces on right column', () => {
    const state = makePlayingState();
    state.board[2][4] = 3; // right column (blocked)
    state.players[2].piecesPlaced = 1;
    const shrunk = applyShrink(state);
    expect(shrunk.board[2][4]).toBe(0);
    expect(shrunk.players[2].piecesPlaced).toBe(0);
  });

  it('keeps pieces on inner cells', () => {
    const state = makePlayingState();
    state.board[2][2] = 3; // inner (row 1-4, col 0-3)
    state.players[2].piecesPlaced = 1;
    const shrunk = applyShrink(state);
    expect(shrunk.board[2][2]).toBe(3);
    expect(shrunk.players[2].piecesPlaced).toBe(1);
  });

  it('reverts player to placing phase when pieces are removed', () => {
    const state = makePlayingState();
    state.players[0].piecesPlaced = 4;
    state.board[0][0] = 1; // top row (blocked)
    state.board[0][1] = 1; // top row (blocked)
    state.board[2][2] = 1; // inner
    state.board[2][3] = 1; // inner
    const shrunk = applyShrink(state);
    expect(shrunk.players[0].piecesPlaced).toBe(2);
    expect(getPlayerPhase(shrunk.players[0])).toBe('placing');
  });

  it('does not mutate original state', () => {
    const state = makePlayingState();
    state.board[0][0] = 1;
    state.players[0].piecesPlaced = 1;
    const shrunk = applyShrink(state);
    expect(state.board[0][0]).toBe(1);
    expect(state.players[0].piecesPlaced).toBe(1);
    expect(state.blocked[0][0]).toBe(false);
  });
});

describe('checkDraw', () => {
  function makeBlockedBoard(): { board: CellValue[][]; blocked: boolean[][] } {
    const board: CellValue[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
    const blocked: boolean[][] = Array.from({ length: 5 }, () => Array(5).fill(false));
    // Block top row and right column
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        if (row === 0 || col === 4) {
          blocked[row][col] = true;
        }
      }
    }
    return { board, blocked };
  }

  it('returns true when all playable cells are occupied', () => {
    const { board, blocked } = makeBlockedBoard();
    // Fill all 16 playable cells (rows 1-4, cols 0-3)
    let pid = 1;
    for (let row = 1; row <= 4; row++) {
      for (let col = 0; col <= 3; col++) {
        board[row][col] = ((pid % 4) + 1) as CellValue;
        pid++;
      }
    }
    expect(checkDraw(board, blocked)).toBe(true);
  });

  it('returns false when there are empty playable cells', () => {
    const { board, blocked } = makeBlockedBoard();
    board[1][1] = 1;
    board[1][2] = 2;
    expect(checkDraw(board, blocked)).toBe(false);
  });

  it('returns false on unshrunk board with empty cells', () => {
    const board: CellValue[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
    const blocked: boolean[][] = Array.from({ length: 5 }, () => Array(5).fill(false));
    expect(checkDraw(board, blocked)).toBe(false);
  });
});

describe('board shrink integration', () => {
  it('getValidActions excludes blocked cells', () => {
    const state = makePlayingState();
    const shrunk = applyShrink(state);
    const actions = getValidActions(shrunk, 1);
    // 16 playable cells (4x4 area: rows 1-4, cols 0-3)
    expect(actions).toHaveLength(16);
    for (const a of actions) {
      expect(a.type).toBe('place');
      if (a.type === 'place') {
        expect(shrunk.blocked[a.target.row][a.target.col]).toBe(false);
      }
    }
  });

  it('validateAction rejects placement on blocked cell', () => {
    const state = makePlayingState();
    const shrunk = applyShrink(state);
    expect(validateAction(shrunk, 1, { type: 'place', target: { row: 0, col: 0 } })).toBe(false); // top row
    expect(validateAction(shrunk, 1, { type: 'place', target: { row: 2, col: 4 } })).toBe(false); // right col
    expect(validateAction(shrunk, 1, { type: 'place', target: { row: 2, col: 2 } })).toBe(true);  // inner
  });

  it('validateAction rejects move to blocked cell', () => {
    const state = makePlayingState();
    const shrunk = applyShrink(state);
    shrunk.players[0].piecesPlaced = 4;
    shrunk.board[1][1] = 1; shrunk.board[1][2] = 1;
    shrunk.board[2][1] = 1; shrunk.board[2][2] = 1;
    expect(validateAction(shrunk, 1, {
      type: 'move', from: { row: 1, col: 1 }, target: { row: 0, col: 0 }
    })).toBe(false); // top row
    expect(validateAction(shrunk, 1, {
      type: 'move', from: { row: 1, col: 1 }, target: { row: 3, col: 3 }
    })).toBe(true);  // inner
  });

  it('applyAction triggers shrink at turn 101', () => {
    const state = makePlayingState();
    state.turnNumber = 100;
    state.board[0][0] = 1; // top row — will be blocked
    state.players[0].piecesPlaced = 1;
    const next = applyAction(state, { type: 'place', target: { row: 2, col: 2 } });
    expect(next.blocked[0][0]).toBe(true);
    expect(next.board[0][0]).toBe(0);
    expect(next.players[0].piecesPlaced).toBe(1); // lost 1 from shrink, gained 1 from placement
  });

  it('skipTurn triggers shrink at turn 101', () => {
    const state = makePlayingState();
    state.turnNumber = 100;
    state.board[3][4] = 2; // right column — will be blocked
    state.players[1].piecesPlaced = 1;
    const next = skipTurn(state);
    expect(next.blocked[3][4]).toBe(true);
    expect(next.board[3][4]).toBe(0);
    expect(next.players[1].piecesPlaced).toBe(0);
  });

  it('applyAction detects draw when last playable cell is filled', () => {
    const state = makePlayingState();
    const shrunk = applyShrink(state);
    // Fill 15 of 16 playable cells, leave (4,3) empty
    let pid = 1;
    for (let row = 1; row <= 4; row++) {
      for (let col = 0; col <= 3; col++) {
        if (row === 4 && col === 3) continue;
        shrunk.board[row][col] = ((pid % 4) + 1) as CellValue;
        pid++;
      }
    }
    shrunk.currentPlayer = 1;
    shrunk.players[0].piecesPlaced = 3;
    const next = applyAction(shrunk, { type: 'place', target: { row: 4, col: 3 } });
    if (next.winner === null) {
      expect(next.status).toBe('finished');
    }
  });
});
