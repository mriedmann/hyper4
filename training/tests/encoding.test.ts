import { describe, it, expect } from 'vitest';
import { encodeState, decodeActionIndex, encodeActionIndex, ACTION_SPACE_SIZE, encodedPlane } from '../src/encoding.js';
import { createInitialState } from 'hyper4-core/game-state.js';
import { applyAction, skipTurn } from 'hyper4-core/rules.js';
import type { GameState, Action } from 'hyper4-core/types.js';

function makePlayingState(): GameState {
  const state = createInitialState();
  state.status = 'playing';
  state.turnNumber = 1;
  return state;
}

describe('encodeState', () => {
  it('returns a tensor of shape [5, 5, 7] (row, col, plane)', () => {
    const state = makePlayingState();
    const encoded = encodeState(state, 1);
    expect(encoded.length).toBe(5);          // 5 rows
    expect(encoded[0].length).toBe(5);       // 5 cols
    expect(encoded[0][0].length).toBe(7);    // 7 planes
  });

  it('encodes blocked cells in plane 5', () => {
    const state = makePlayingState();
    state.blocked[0][0] = true;
    state.blocked[2][4] = true;
    const encoded = encodeState(state, 1);
    expect(encoded[0][0][5]).toBe(1);
    expect(encoded[2][4][5]).toBe(1);
    expect(encoded[2][2][5]).toBe(0);
  });

  it('encodes turn progress in plane 6 (broadcast across grid)', () => {
    const state = makePlayingState();
    state.turnNumber = 50;
    const encoded = encodeState(state, 1);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        expect(encoded[row][col][6]).toBeCloseTo(0.5, 5);
      }
    }
  });

  it('turn progress saturates at 1.0 after SHRINK_AFTER_TURN', () => {
    const state = makePlayingState();
    state.turnNumber = 200;
    const encoded = encodeState(state, 1);
    expect(encoded[0][0][6]).toBe(1.0);
  });

  it('encodes empty board as all zeros for piece planes', () => {
    const state = makePlayingState();
    const encoded = encodeState(state, 1);
    for (let plane = 0; plane < 4; plane++) {
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
          expect(encoded[row][col][plane]).toBe(0);
        }
      }
    }
  });

  it('encodes phase plane as all 0s during placing phase', () => {
    const state = makePlayingState();
    const encoded = encodeState(state, 1);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        expect(encoded[row][col][4]).toBe(0);
      }
    }
  });

  it('encodes phase plane as all 1s during moving phase', () => {
    let state = makePlayingState();
    for (let i = 0; i < 4; i++) {
      state = applyAction(state, { type: 'place', target: { row: i, col: 0 } });
      state = skipTurn(state); state = skipTurn(state); state = skipTurn(state);
    }
    const encoded = encodeState(state, 1);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        expect(encoded[row][col][4]).toBe(1);
      }
    }
  });

  it('encodes current player pieces in plane 0', () => {
    let state = makePlayingState();
    state = applyAction(state, { type: 'place', target: { row: 0, col: 0 } });
    state = applyAction(state, { type: 'place', target: { row: 1, col: 1 } });
    // Now it's player 3's turn. Encode from player 3's perspective.
    const encoded = encodeState(state, 3);
    // Plane 0 = player 3's pieces (none yet)
    expect(encoded[0][0][0]).toBe(0);
    expect(encoded[1][1][0]).toBe(0);
    // Plane 2 = player 1's pieces (player after 4; offset = (1-3+4)%4 = 2)
    expect(encoded[0][0][2]).toBe(1);
    // Plane 3 = player 2's pieces (offset = (2-3+4)%4 = 3)
    expect(encoded[1][1][3]).toBe(1);
  });

  it('uses relative player ordering from current player perspective', () => {
    let state = makePlayingState();
    state = applyAction(state, { type: 'place', target: { row: 2, col: 3 } });
    // Encode from player 1's perspective: plane 0 = player 1
    const encoded1 = encodeState(state, 1);
    expect(encoded1[2][3][0]).toBe(1);
    // Encode from player 2's perspective: plane 3 = player 1 (offset = (1-2+4)%4 = 3)
    const encoded2 = encodeState(state, 2);
    expect(encoded2[2][3][3]).toBe(1);
  });

  it('encodedPlane helper returns [row][col] view of a plane', () => {
    const state = makePlayingState();
    state.blocked[0][0] = true;
    state.blocked[4][4] = true;
    const encoded = encodeState(state, 1);
    const blockedPlane = encodedPlane(encoded, 5);
    expect(blockedPlane[0][0]).toBe(1);
    expect(blockedPlane[4][4]).toBe(1);
    expect(blockedPlane[2][2]).toBe(0);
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
    expect(idx3).toBe(8);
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
