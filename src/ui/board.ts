import type { GameState, PlayerId, Pos, Action } from '../core/types.js';
import { BOARD_SIZE, getPlayerPhase } from '../core/types.js';
import { getValidActions, getPlayerState } from '../core/rules.js';

export type ActionCallback = (action: Action) => void;

export class BoardRenderer {
  private container: HTMLElement;
  private cells: HTMLElement[][] = [];
  private selectedPiece: Pos | null = null;
  private currentState: GameState | null = null;
  private localPlayer: PlayerId | null = null;
  private onAction: ActionCallback | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.buildGrid();
  }

  setLocalPlayer(playerId: PlayerId | null): void {
    this.localPlayer = playerId;
  }

  setActionCallback(cb: ActionCallback): void {
    this.onAction = cb;
  }

  private buildGrid(): void {
    this.container.innerHTML = '';
    for (let row = 0; row < BOARD_SIZE; row++) {
      this.cells[row] = [];
      for (let col = 0; col < BOARD_SIZE; col++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = String(row);
        cell.dataset.col = String(col);
        cell.addEventListener('click', () => this.handleCellClick(row, col));
        this.container.appendChild(cell);
        this.cells[row][col] = cell;
      }
    }
  }

  update(state: GameState): void {
    // Clear selection when the turn changes (timeout, new player, etc.)
    if (this.currentState && state.currentPlayer !== this.currentState.currentPlayer) {
      this.selectedPiece = null;
    }
    this.currentState = state;
    // In local/hot-seat mode (localPlayer === null), the current player always acts
    const activePlayer = this.localPlayer ?? state.currentPlayer;
    const isMyTurn = this.localPlayer === null || state.currentPlayer === this.localPlayer;
    const player = getPlayerState(state, activePlayer);
    const phase = getPlayerPhase(player);

    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col < BOARD_SIZE; col++) {
        const cell = this.cells[row][col];
        const value = state.board[row][col];

        cell.innerHTML = '';
        cell.className = 'cell';

        if (state.blocked[row][col]) {
          cell.classList.add('blocked');
          continue;
        }

        if (value !== 0) {
          const piece = document.createElement('div');
          piece.className = `piece p${value}`;
          if (isMyTurn && phase === 'moving' && value === activePlayer && !this.selectedPiece) {
            piece.classList.add('selectable');
          }
          cell.appendChild(piece);
        }

        if (this.selectedPiece?.row === row && this.selectedPiece?.col === col) {
          cell.classList.add('selected');
        }

        if (isMyTurn && this.selectedPiece && value === 0 && !state.blocked[row][col]) {
          cell.classList.add('valid-target');
        }

        if (isMyTurn && phase === 'placing' && value === 0 && !this.selectedPiece && !state.blocked[row][col]) {
          cell.classList.add('valid-target');
        }
      }
    }
  }

  private handleCellClick(row: number, col: number): void {
    if (!this.currentState || !this.onAction) return;
    if (this.currentState.status !== 'playing') return;
    if (this.currentState.blocked[row][col]) return;

    const activePlayer = this.localPlayer ?? this.currentState.currentPlayer;
    if (this.localPlayer !== null && this.currentState.currentPlayer !== this.localPlayer) return;

    const player = getPlayerState(this.currentState, activePlayer);
    const phase = getPlayerPhase(player);
    const cellValue = this.currentState.board[row][col];

    if (phase === 'placing') {
      if (cellValue === 0) {
        this.onAction({ type: 'place', target: { row, col } });
      }
    } else {
      if (this.selectedPiece) {
        if (cellValue === 0) {
          this.onAction({
            type: 'move',
            from: this.selectedPiece,
            target: { row, col },
          });
          this.selectedPiece = null;
        } else if (cellValue === activePlayer) {
          if (this.selectedPiece.row === row && this.selectedPiece.col === col) {
            this.selectedPiece = null;
          } else {
            this.selectedPiece = { row, col };
          }
          this.update(this.currentState);
        } else {
          this.selectedPiece = null;
          this.update(this.currentState);
        }
      } else {
        if (cellValue === activePlayer) {
          this.selectedPiece = { row, col };
          this.update(this.currentState);
        }
      }
    }
  }

  clearSelection(): void {
    this.selectedPiece = null;
  }
}
