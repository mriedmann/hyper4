import { describe, it, expect } from 'vitest';
import { encodeState, decodeActionIndex, encodeActionIndex, ACTION_SPACE_SIZE } from '../src/encoding.js';
import { createInitialState } from 'hyper4-core/game-state.js';
import { applyAction, skipTurn } from 'hyper4-core/rules.js';
import type { PlayerId, GameState, Action } from 'hyper4-core/types.js';
import { BOARD_SIZE, MAX_PIECES } from 'hyper4-core/types.js';

function makePlayingState(): GameState {
  const state = createInitialState();
  state.status = 'playing';
  state.turnNumber = 1;
  return state;
}

describe('encodeState', () => {
  it('returns a tensor of shape [5, 5, 5]', () => {
    const state = makePlayingState();
    const encoded = encodeState(state, 1);
    expect(encoded.length).toBe(5);          // 5 planes
    expect(encoded[0].length).toBe(5);       // 5 rows
    expect(encoded[0][0].length).toBe(5);    // 5 cols
  });

  it('encodes empty board as all zeros for piece planes', () => {
    const state = makePlayingState();
    const encoded = encodeState(state, 1);
    // Planes 0-3 (piece planes) should all be zero on empty board
    for (let plane = 0; plane < 4; plane++) {
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
          expect(encoded[plane][row][col]).toBe(0);
        }
      }
    }
  });

  it('encodes phase plane as all 0s during placing phase', () => {
    const state = makePlayingState();
    const encoded = encodeState(state, 1);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        expect(encoded[4][row][col]).toBe(0);
      }
    }
  });

  it('encodes phase plane as all 1s during moving phase', () => {
    let state = makePlayingState();
    // Place 4 pieces for player 1
    for (let i = 0; i < 4; i++) {
      state = applyAction(state, { type: 'place', target: { row: i, col: 0 } });
      state = skipTurn(state); state = skipTurn(state); state = skipTurn(state);
    }
    const encoded = encodeState(state, 1);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        expect(encoded[4][row][col]).toBe(1);
      }
    }
  });

  it('encodes current player pieces in plane 0', () => {
    let state = makePlayingState();
    // Player 1 places at (0,0)
    state = applyAction(state, { type: 'place', target: { row: 0, col: 0 } });
    // Now it's player 2's turn - but encode from player 1's perspective while it's player 2's turn
    // Player 2 places at (1,1)
    state = applyAction(state, { type: 'place', target: { row: 1, col: 1 } });
    // Now it's player 3's turn. Encode from player 3's perspective.
    const encoded = encodeState(state, 3);
    // Plane 0 = player 3's pieces (none yet)
    expect(encoded[0][0][0]).toBe(0);
    expect(encoded[0][1][1]).toBe(0);
    // Plane 1 = player 4's pieces (next after 3, none yet)
    // Plane 2 = player 1's pieces (player after 4)
    expect(encoded[2][0][0]).toBe(1);
    // Plane 3 = player 2's pieces (last)
    expect(encoded[3][1][1]).toBe(1);
  });

  it('uses relative player ordering from current player perspective', () => {
    let state = makePlayingState();
    state = applyAction(state, { type: 'place', target: { row: 2, col: 3 } });
    // Encode from player 1's perspective: plane 0 = player 1
    const encoded1 = encodeState(state, 1);
    expect(encoded1[0][2][3]).toBe(1);
    // Encode from player 2's perspective: plane 3 = player 1 (3 steps back from 2)
    const encoded2 = encodeState(state, 2);
    expect(encoded2[3][2][3]).toBe(1);
  });
});

describe('ACTION_SPACE_SIZE', () => {
  it('is 625 (25 place + 25*24 move)', () => {
    expect(ACTION_SPACE_SIZE).toBe(625);
  });
});

describe('encodeActionIndex', () => {
  it('encodes place actions as cell index (0-24)', () => {
    const idx = encodeActionIndex({ type: 'place', target: { row: 0, col: 0 } });
    expect(idx).toBe(0);
    const idx2 = encodeActionIndex({ type: 'place', target: { row: 4, col: 4 } });
    expect(idx2).toBe(24);
    const idx3 = encodeActionIndex({ type: 'place', target: { row: 1, col: 3 } });
    expect(idx3).toBe(8); // 1*5 + 3
  });

  it('encodes move actions as 25 + from*24 + to_offset', () => {
    const action: Action = { type: 'move', from: { row: 0, col: 0 }, target: { row: 0, col: 1 } };
    const idx = encodeActionIndex(action);
    expect(idx).toBeGreaterThanOrEqual(25);
    expect(idx).toBeLessThan(ACTION_SPACE_SIZE);
  });

  it('is consistent with decodeActionIndex for place actions', () => {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        const action: Action = { type: 'place', target: { row, col } };
        const idx = encodeActionIndex(action);
        const decoded = decodeActionIndex(idx);
        expect(decoded).toEqual(action);
      }
    }
  });

  it('is consistent with decodeActionIndex for move actions', () => {
    // Test a sample of move actions
    const positions = [
      { row: 0, col: 0 }, { row: 2, col: 3 }, { row: 4, col: 4 },
    ];
    for (const from of positions) {
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
          if (from.row === row && from.col === col) continue;
          const action: Action = { type: 'move', from, target: { row, col } };
          const idx = encodeActionIndex(action);
          const decoded = decodeActionIndex(idx);
          expect(decoded).toEqual(action);
        }
      }
    }
  });

  it('produces unique indices for all move actions', () => {
    const seen = new Set<number>();
    for (let fr = 0; fr < 25; fr++) {
      for (let tc = 0; tc < 25; tc++) {
        if (fr === tc) continue;
        const fromRow = Math.floor(fr / 5);
        const fromCol = fr % 5;
        const toRow = Math.floor(tc / 5);
        const toCol = tc % 5;
        const idx = encodeActionIndex({
          type: 'move',
          from: { row: fromRow, col: fromCol },
          target: { row: toRow, col: toCol },
        });
        expect(seen.has(idx)).toBe(false);
        seen.add(idx);
      }
    }
  });
});

describe('decodeActionIndex', () => {
  it('decodes index 0 as place at (0,0)', () => {
    expect(decodeActionIndex(0)).toEqual({ type: 'place', target: { row: 0, col: 0 } });
  });

  it('decodes index 24 as place at (4,4)', () => {
    expect(decodeActionIndex(24)).toEqual({ type: 'place', target: { row: 4, col: 4 } });
  });

  it('decodes indices >= 25 as move actions', () => {
    const decoded = decodeActionIndex(25);
    expect(decoded.type).toBe('move');
  });
});
