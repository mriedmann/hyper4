import type { GameState, PlayerId, Action } from '../core/types.js';
import { BOARD_SIZE, SHRINK_AFTER_TURN, getPlayerPhase } from '../core/types.js';
import { getPlayerState } from '../core/rules.js';

// 25 place actions + 25 * 24 move actions
export const ACTION_SPACE_SIZE = 25 + 25 * 24; // 625

// Number of input feature planes
export const INPUT_PLANES = 7;

/**
 * Encode the game state as a [5][5][7] tensor (channels-last: row, col, plane).
 * This matches the TensorFlow.js conv2d default data format.
 *
 * Planes are relative to the given player:
 *   0: current player's pieces
 *   1: next player's pieces (+1)
 *   2: player +2's pieces
 *   3: player +3's pieces
 *   4: phase flag (all 1s if moving, all 0s if placing)
 *   5: blocked cells (1 where blocked, 0 elsewhere)
 *   6: turn progress (turnNumber / SHRINK_AFTER_TURN, clamped to 1.0)
 *
 * Test helpers may want to index `encoded[plane][row][col]` — use
 * `encodedPlane(encoded, plane)` or read `encoded[row][col][plane]`.
 */
export function encodeState(state: GameState, playerId: PlayerId): number[][][] {
  // [row][col][plane]
  const tensor: number[][][] = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => new Array(INPUT_PLANES).fill(0))
  );

  const player = getPlayerState(state, playerId);
  const inMovingPhase = getPlayerPhase(player) === 'moving' ? 1 : 0;
  const progress = Math.min(1, state.turnNumber / SHRINK_AFTER_TURN);

  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const cell = state.board[row][col];
      // Piece planes (0-3) via relative offset
      if (cell !== 0) {
        const offset = (cell - playerId + 4) % 4;
        tensor[row][col][offset] = 1;
      }
      tensor[row][col][4] = inMovingPhase;
      tensor[row][col][5] = state.blocked[row][col] ? 1 : 0;
      tensor[row][col][6] = progress;
    }
  }

  return tensor;
}

/**
 * Convenience accessor that returns a 2D slice for a given plane.
 * Useful in tests where indexing by [plane][row][col] is more natural.
 */
export function encodedPlane(encoded: number[][][], plane: number): number[][] {
  return encoded.map((row) => row.map((cellChannels) => cellChannels[plane]));
}

/**
 * Encode an action as an index into the flat action space.
 * Place: row * 5 + col (indices 0-24)
 * Move: 25 + fromIndex * 24 + toOffset (indices 25-624)
 *   where toOffset skips the fromIndex position
 */
export function encodeActionIndex(action: Action): number {
  if (action.type === 'place') {
    return action.target.row * BOARD_SIZE + action.target.col;
  }

  const fromIndex = action.from.row * BOARD_SIZE + action.from.col;
  const toIndex = action.target.row * BOARD_SIZE + action.target.col;
  // toOffset: index into the 24 cells that are not fromIndex
  const toOffset = toIndex > fromIndex ? toIndex - 1 : toIndex;
  return 25 + fromIndex * 24 + toOffset;
}

/**
 * Decode a flat action index back into an Action.
 */
export function decodeActionIndex(index: number): Action {
  if (index < 25) {
    return {
      type: 'place',
      target: { row: Math.floor(index / BOARD_SIZE), col: index % BOARD_SIZE },
    };
  }

  const moveIndex = index - 25;
  const fromIndex = Math.floor(moveIndex / 24);
  const toOffset = moveIndex % 24;
  // Reverse the skip: if toOffset >= fromIndex, actual toIndex is toOffset + 1
  const toIndex = toOffset >= fromIndex ? toOffset + 1 : toOffset;

  return {
    type: 'move',
    from: { row: Math.floor(fromIndex / BOARD_SIZE), col: fromIndex % BOARD_SIZE },
    target: { row: Math.floor(toIndex / BOARD_SIZE), col: toIndex % BOARD_SIZE },
  };
}
