import type { GameState, PlayerId, Action } from 'hyper4-core/types.js';
import { BOARD_SIZE, MAX_PIECES, getPlayerPhase } from 'hyper4-core/types.js';
import { getPlayerState } from 'hyper4-core/rules.js';

// 25 place actions + 25 * 24 move actions
export const ACTION_SPACE_SIZE = 25 + 25 * 24; // 625

/**
 * Encode the game state as a [5][5][5] tensor (5 feature planes).
 * Planes are relative to the given player:
 *   0: current player's pieces
 *   1: next player's pieces (+1)
 *   2: player +2's pieces
 *   3: player +3's pieces
 *   4: phase flag (all 1s if moving, all 0s if placing)
 */
export function encodeState(state: GameState, playerId: PlayerId): number[][][] {
  const planes: number[][][] = Array.from({ length: 5 }, () =>
    Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(0))
  );

  // Map relative player offsets to actual player IDs
  for (let offset = 0; offset < 4; offset++) {
    const pid = (((playerId - 1 + offset) % 4) + 1) as PlayerId;
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        if (state.board[row][col] === pid) {
          planes[offset][row][col] = 1;
        }
      }
    }
  }

  // Phase plane
  const player = getPlayerState(state, playerId);
  const phase = getPlayerPhase(player);
  if (phase === 'moving') {
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        planes[4][row][col] = 1;
      }
    }
  }

  return planes;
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
