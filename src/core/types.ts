export type PlayerId = 1 | 2 | 3 | 4;
export type CellValue = 0 | PlayerId;

export const BOARD_SIZE = 5;
export const MAX_PIECES = 4;
export const TURN_TIME_MS = 5000;
export const PLAYER_COUNT = 4;
export const SHRINK_AFTER_TURN = 100;

export interface Pos {
  row: number;
  col: number;
}

export interface PlayerState {
  id: PlayerId;
  piecesPlaced: number;
  connected: boolean;
}

export type Action =
  | { type: 'place'; target: Pos }
  | { type: 'move'; from: Pos; target: Pos };

export type GameStatus = 'waiting' | 'playing' | 'finished';

export interface GameState {
  board: CellValue[][];
  blocked: boolean[][];
  players: PlayerState[];
  currentPlayer: PlayerId;
  turnStartedAt: number;
  turnTimeLimit: number;
  winner: PlayerId | null;
  turnNumber: number;
  status: GameStatus;
}

export function getPlayerPhase(player: PlayerState): 'placing' | 'moving' {
  return player.piecesPlaced < MAX_PIECES ? 'placing' : 'moving';
}
