import {
  type GameState,
  type PlayerId,
  type Action,
  TURN_TIME_MS,
} from './types.js';
import { createInitialState } from './game-state.js';
import { validateAction, applyAction, skipTurn } from './rules.js';

export interface GameEvents {
  onStateChange(state: GameState): void;
  onTurnTimeout(playerId: PlayerId): void;
  onGameOver(winner: PlayerId | null): void;
}

export class Game {
  private state: GameState;
  private timerHandle: ReturnType<typeof setTimeout> | null = null;
  private events: GameEvents;

  constructor(events: GameEvents) {
    this.state = createInitialState();
    this.events = events;
  }

  getState(): Readonly<GameState> {
    return this.state;
  }

  setState(state: GameState): void {
    this.state = state;
    this.events.onStateChange(this.state);
  }

  start(): void {
    this.state.status = 'playing';
    this.state.turnStartedAt = Date.now();
    this.state.turnNumber = 1;
    this.startTimer();
    this.events.onStateChange(this.state);
  }

  submitAction(playerId: PlayerId, action: Action): boolean {
    if (!validateAction(this.state, playerId, action)) {
      return false;
    }

    this.clearTimer();
    this.state = applyAction(this.state, action);

    if (this.state.status === 'finished') {
      this.events.onGameOver(this.state.winner);
    } else {
      this.startTimer();
    }

    this.events.onStateChange(this.state);
    return true;
  }

  private startTimer(): void {
    this.clearTimer();
    if (this.state.turnTimeLimit <= 0) return;

    const currentPlayer = this.state.currentPlayer;
    this.timerHandle = setTimeout(() => {
      this.handleTimeout(currentPlayer);
    }, this.state.turnTimeLimit);
  }

  private handleTimeout(playerId: PlayerId): void {
    if (this.state.currentPlayer !== playerId) return;
    if (this.state.status !== 'playing') return;

    this.events.onTurnTimeout(playerId);
    this.state = skipTurn(this.state);

    if (this.state.status === 'finished') {
      this.events.onGameOver(this.state.winner);
    } else {
      this.startTimer();
    }

    this.events.onStateChange(this.state);
  }

  private clearTimer(): void {
    if (this.timerHandle !== null) {
      clearTimeout(this.timerHandle);
      this.timerHandle = null;
    }
  }

  destroy(): void {
    this.clearTimer();
  }
}
