import {
  type GameState,
  type PlayerId,
  type Action,
  type Pos,
  type CellValue,
  BOARD_SIZE,
  MAX_PIECES,
  getPlayerPhase,
} from './types.js';
import { cloneState } from './game-state.js';

export function getPlayerState(state: GameState, playerId: PlayerId) {
  return state.players[playerId - 1];
}

export function getValidActions(state: GameState, playerId: PlayerId): Action[] {
  const player = getPlayerState(state, playerId);
  const phase = getPlayerPhase(player);
  const actions: Action[] = [];

  const emptyCells: Pos[] = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      if (state.board[row][col] === 0) {
        emptyCells.push({ row, col });
      }
    }
  }

  if (phase === 'placing') {
    for (const target of emptyCells) {
      actions.push({ type: 'place', target });
    }
  } else {
    const ownPieces: Pos[] = [];
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        if (state.board[row][col] === playerId) {
          ownPieces.push({ row, col });
        }
      }
    }
    for (const from of ownPieces) {
      for (const target of emptyCells) {
        actions.push({ type: 'move', from, target });
      }
    }
  }

  return actions;
}

export function validateAction(
  state: GameState,
  playerId: PlayerId,
  action: Action
): boolean {
  if (state.currentPlayer !== playerId) return false;
  if (state.status !== 'playing') return false;

  const player = getPlayerState(state, playerId);
  const phase = getPlayerPhase(player);

  if (action.type === 'place') {
    if (phase !== 'placing') return false;
    const { row, col } = action.target;
    if (!isInBounds(row, col)) return false;
    if (state.board[row][col] !== 0) return false;
    return true;
  }

  if (action.type === 'move') {
    if (phase !== 'moving') return false;
    const { from, target } = action;
    if (!isInBounds(from.row, from.col)) return false;
    if (!isInBounds(target.row, target.col)) return false;
    if (state.board[from.row][from.col] !== playerId) return false;
    if (state.board[target.row][target.col] !== 0) return false;
    if (from.row === target.row && from.col === target.col) return false;
    return true;
  }

  return false;
}

export function applyAction(state: GameState, action: Action): GameState {
  const next = cloneState(state);
  const player = getPlayerState(next, next.currentPlayer);

  if (action.type === 'place') {
    next.board[action.target.row][action.target.col] = next.currentPlayer;
    player.piecesPlaced++;
  } else {
    next.board[action.from.row][action.from.col] = 0;
    next.board[action.target.row][action.target.col] = next.currentPlayer;
  }

  const winner = checkWin(next.board);
  if (winner !== null) {
    next.winner = winner;
    next.status = 'finished';
  }

  next.turnNumber++;
  next.currentPlayer = nextPlayer(next.currentPlayer);
  next.turnStartedAt = Date.now();

  return next;
}

export function skipTurn(state: GameState): GameState {
  const next = cloneState(state);
  next.turnNumber++;
  next.currentPlayer = nextPlayer(next.currentPlayer);
  next.turnStartedAt = Date.now();
  return next;
}

export function checkWin(board: CellValue[][]): PlayerId | null {
  // Check all possible lines of 4 on a 5x5 board
  const directions = [
    { dr: 0, dc: 1 },  // horizontal
    { dr: 1, dc: 0 },  // vertical
    { dr: 1, dc: 1 },  // diagonal down-right
    { dr: 1, dc: -1 }, // diagonal down-left
  ];

  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const cell = board[row][col];
      if (cell === 0) continue;

      for (const { dr, dc } of directions) {
        const endRow = row + dr * 3;
        const endCol = col + dc * 3;
        if (!isInBounds(endRow, endCol)) continue;

        let win = true;
        for (let i = 1; i < 4; i++) {
          if (board[row + dr * i][col + dc * i] !== cell) {
            win = false;
            break;
          }
        }
        if (win) return cell as PlayerId;
      }
    }
  }

  return null;
}

function nextPlayer(current: PlayerId): PlayerId {
  return ((current % 4) + 1) as PlayerId;
}

function isInBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}
