import type { PlayerId } from '../core/types.js';
import { PLAYER_COUNT } from '../core/types.js';

export type LobbyAction =
  | { type: 'create' }
  | { type: 'join'; roomCode: string }
  | { type: 'start' };

export class LobbyUI {
  private lobbyEl: HTMLElement;
  private joinForm: HTMLElement;
  private roomInfo: HTMLElement;
  private roomCodeEl: HTMLElement;
  private playerList: HTMLElement;
  private btnStart: HTMLElement;
  private startHint: HTMLElement;

  constructor(onAction: (action: LobbyAction) => void) {
    this.lobbyEl = document.getElementById('lobby')!;
    this.joinForm = document.getElementById('join-form')!;
    this.roomInfo = document.getElementById('room-info')!;
    this.roomCodeEl = document.getElementById('room-code')!;
    this.playerList = document.getElementById('player-list')!;
    this.btnStart = document.getElementById('btn-start')!;
    this.startHint = document.getElementById('start-hint')!;

    document.getElementById('btn-create')!.addEventListener('click', () => {
      onAction({ type: 'create' });
    });

    document.getElementById('btn-join')!.addEventListener('click', () => {
      this.joinForm.hidden = false;
    });

    document.getElementById('btn-join-confirm')!.addEventListener('click', () => {
      const input = document.getElementById('room-input') as HTMLInputElement;
      const code = input.value.trim().toLowerCase();
      if (code.length >= 4) {
        onAction({ type: 'join', roomCode: code });
      }
    });

    document.getElementById('btn-copy-code')!.addEventListener('click', () => {
      const code = this.roomCodeEl.textContent || '';
      navigator.clipboard.writeText(code);
    });

    this.btnStart.addEventListener('click', () => {
      onAction({ type: 'start' });
    });
  }

  showRoom(roomCode: string, isHost: boolean): void {
    this.joinForm.hidden = true;
    this.roomInfo.hidden = false;
    this.roomCodeEl.textContent = roomCode;
    // Host can start immediately; joiners wait for host.
    this.btnStart.hidden = !isHost;
    this.startHint.hidden = !isHost;

    this.playerList.innerHTML = '';
    for (let i = 1; i <= PLAYER_COUNT; i++) {
      const dot = document.createElement('div');
      dot.className = `player-dot p${i}`;
      dot.id = `lobby-dot-${i}`;
      this.playerList.appendChild(dot);
    }
  }

  updatePlayers(connectedIds: PlayerId[]): void {
    for (let i = 1; i <= PLAYER_COUNT; i++) {
      const dot = document.getElementById(`lobby-dot-${i}`);
      if (dot) {
        dot.classList.toggle('connected', connectedIds.includes(i as PlayerId));
      }
    }
  }

  hide(): void {
    this.lobbyEl.hidden = true;
  }

  show(): void {
    this.lobbyEl.hidden = false;
    this.roomInfo.hidden = true;
    this.joinForm.hidden = true;
  }
}
