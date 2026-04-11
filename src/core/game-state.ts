import {
  type GameState,
  type CellValue,
  type PlayerId,
  BOARD_SIZE,
  PLAYER_COUNT,
  TURN_TIME_MS,
} from './types.js';

export function createEmptyBoard(): CellValue[][] {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => 0 as CellValue)
  );
}

export function createEmptyBlocked(): boolean[][] {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => false)
  );
}

export function createInitialState(): GameState {
  const players = Array.from({ length: PLAYER_COUNT }, (_, i) => ({
    id: (i + 1) as PlayerId,
    piecesPlaced: 0,
    connected: true,
  }));

  return {
    board: createEmptyBoard(),
    blocked: createEmptyBlocked(),
    players,
    currentPlayer: 1,
    turnStartedAt: 0,
    turnTimeLimit: TURN_TIME_MS,
    winner: null,
    turnNumber: 0,
    status: 'waiting',
  };
}

export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state));
}

export function serializeState(state: GameState): string {
  return JSON.stringify(state);
}

export function deserializeState(data: string): GameState {
  return JSON.parse(data) as GameState;
}
