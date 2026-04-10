import type { PlayerId } from '../core/types.js';
import { PLAYER_COUNT } from '../core/types.js';

export type LobbyAction =
  | { type: 'create' }
  | { type: 'join'; roomCode: string }
  | { type: 'local'; aiPlayers: Set<PlayerId> }
  | { type: 'start' };

export class LobbyUI {
  private onAction: (action: LobbyAction) => void;
  private lobbyEl: HTMLElement;
  private joinForm: HTMLElement;
  private roomInfo: HTMLElement;
  private roomCodeEl: HTMLElement;
  private playerList: HTMLElement;
  private btnStart: HTMLElement;
  private localSetup: HTMLElement;
  private aiPlayers = new Set<PlayerId>();

  constructor(onAction: (action: LobbyAction) => void) {
    this.onAction = onAction;
    this.lobbyEl = document.getElementById('lobby')!;
    this.joinForm = document.getElementById('join-form')!;
    this.roomInfo = document.getElementById('room-info')!;
    this.roomCodeEl = document.getElementById('room-code')!;
    this.playerList = document.getElementById('player-list')!;
    this.btnStart = document.getElementById('btn-start')!;
    this.localSetup = document.getElementById('local-setup')!;

    document.getElementById('btn-create')!.addEventListener('click', () => {
      onAction({ type: 'create' });
    });

    document.getElementById('btn-local')!.addEventListener('click', () => {
      this.showLocalSetup();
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

    document.getElementById('btn-start-local')!.addEventListener('click', () => {
      onAction({ type: 'local', aiPlayers: new Set(this.aiPlayers) });
    });

    this.btnStart.addEventListener('click', () => {
      onAction({ type: 'start' });
    });
  }

  private showLocalSetup(): void {
    this.localSetup.hidden = false;
    this.aiPlayers.clear();
    // Default: player 1 is human, 2-4 are AI
    this.aiPlayers.add(2);
    this.aiPlayers.add(3);
    this.aiPlayers.add(4);
    this.renderLocalSlots();
  }

  private renderLocalSlots(): void {
    const container = document.getElementById('local-player-slots')!;
    container.innerHTML = '';

    const NAMES = ['', 'Red', 'Blue', 'Green', 'Yellow'];

    for (let i = 1; i <= PLAYER_COUNT; i++) {
      const pid = i as PlayerId;
      const isAI = this.aiPlayers.has(pid);

      const slot = document.createElement('div');
      slot.className = `player-slot p${i}`;

      const dot = document.createElement('div');
      dot.className = `slot-dot p${i}`;
      slot.appendChild(dot);

      const label = document.createElement('span');
      label.className = 'slot-name';
      label.textContent = NAMES[i];
      slot.appendChild(label);

      const toggle = document.createElement('button');
      toggle.className = `slot-toggle ${isAI ? 'ai' : 'human'}`;
      toggle.textContent = isAI ? 'AI' : 'Human';
      toggle.addEventListener('click', () => {
        if (this.aiPlayers.has(pid)) {
          this.aiPlayers.delete(pid);
        } else {
          this.aiPlayers.add(pid);
        }
        this.renderLocalSlots();
      });
      slot.appendChild(toggle);

      container.appendChild(slot);
    }
  }

  showRoom(roomCode: string, isHost: boolean): void {
    this.joinForm.hidden = true;
    this.localSetup.hidden = true;
    this.roomInfo.hidden = false;
    this.roomCodeEl.textContent = roomCode;
    this.btnStart.hidden = !isHost;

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

    if (connectedIds.length === PLAYER_COUNT) {
      this.btnStart.hidden = false;
    }
  }

  hide(): void {
    this.lobbyEl.hidden = true;
  }

  show(): void {
    this.lobbyEl.hidden = false;
    this.roomInfo.hidden = true;
    this.joinForm.hidden = true;
    this.localSetup.hidden = true;
  }
}
