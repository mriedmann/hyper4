import type { GameState, PlayerId } from '../core/types.js';
import { PLAYER_COUNT, getPlayerPhase } from '../core/types.js';
import { getPlayerState } from '../core/rules.js';

const PLAYER_COLORS = ['', '#e74c3c', '#3498db', '#2ecc71', '#f1c40f'];
const PLAYER_NAMES = ['', 'Red', 'Blue', 'Green', 'Yellow'];

export class HudRenderer {
  private indicatorsEl: HTMLElement;
  private turnDot: HTMLElement;
  private turnText: HTMLElement;
  private timerBar: HTMLElement;
  private youAreEl: HTMLElement;
  private localPlayer: PlayerId | null = null;
  private aiPlayers = new Set<PlayerId>();

  constructor() {
    this.indicatorsEl = document.getElementById('player-indicators')!;
    this.turnDot = document.getElementById('turn-dot')!;
    this.turnText = document.getElementById('turn-text')!;
    this.timerBar = document.getElementById('timer-bar')!;
    this.youAreEl = document.getElementById('you-are')!;
    this.buildIndicators();
  }

  setLocalPlayer(playerId: PlayerId | null): void {
    this.localPlayer = playerId;
    if (playerId) {
      this.youAreEl.hidden = false;
      this.youAreEl.innerHTML = `You are <span class="you-are-dot p${playerId}"></span> ${PLAYER_NAMES[playerId]}`;
    } else {
      this.youAreEl.hidden = true;
    }
  }

  setAiPlayers(aiPlayers: Set<PlayerId>): void {
    this.aiPlayers = aiPlayers;
    this.buildIndicators();
  }

  private buildIndicators(): void {
    this.indicatorsEl.innerHTML = '';
    for (let i = 1; i <= PLAYER_COUNT; i++) {
      const ind = document.createElement('div');
      ind.className = 'indicator';
      ind.id = `indicator-${i}`;
      const suffix = this.aiPlayers.has(i as PlayerId) ? ' (AI)' : '';
      ind.innerHTML = `<div class="indicator-dot p${i}"></div><span>${PLAYER_NAMES[i]}${suffix}</span>`;
      this.indicatorsEl.appendChild(ind);
    }
  }

  update(state: GameState): void {
    for (let i = 1; i <= PLAYER_COUNT; i++) {
      const el = document.getElementById(`indicator-${i}`);
      if (el) {
        el.classList.toggle('active', i === state.currentPlayer);
      }
    }

    const player = getPlayerState(state, state.currentPlayer);
    const phase = getPlayerPhase(player);
    const isMe = state.currentPlayer === this.localPlayer;
    const name = isMe ? 'Your' : `${PLAYER_NAMES[state.currentPlayer]}'s`;

    // Update turn dot color
    this.turnDot.className = `turn-dot p${state.currentPlayer}`;

    if (state.status === 'playing') {
      const phaseText = phase === 'placing'
        ? `${name} turn — place a piece`
        : `${name} turn — move a piece`;
      this.turnText.textContent = phaseText;
    } else if (state.status === 'finished') {
      if (state.winner) {
        const winnerName = state.winner === this.localPlayer ? 'You' : PLAYER_NAMES[state.winner];
        this.turnText.textContent = `${winnerName} won!`;
        this.turnDot.className = `turn-dot p${state.winner}`;
      } else {
        this.turnText.textContent = 'Draw!';
        this.turnDot.className = 'turn-dot';
      }
    }

    this.timerBar.style.background = PLAYER_COLORS[state.currentPlayer] || '';
    this.restartTimer(state);
  }

  private restartTimer(state: GameState): void {
    this.timerBar.classList.remove('running');
    // Force reflow to restart animation
    void this.timerBar.offsetWidth;
    if (state.status === 'playing' && state.turnTimeLimit > 0) {
      this.timerBar.style.animationDuration = `${state.turnTimeLimit}ms`;
      this.timerBar.classList.add('running');
    }
  }
}
