import type { GameState, PlayerId, Action } from '../core/types.js';
import { PLAYER_COUNT } from '../core/types.js';
import { Game } from '../core/game.js';
import { getValidActions } from '../core/rules.js';
import { BoardRenderer } from './board.js';
import { HudRenderer } from './hud.js';
import { LobbyUI } from './lobby.js';
import { randomAgent } from '../ai/random-agent.js';
import { TacticalAgent } from '../ai/tactical-agent.js';
import type { Agent } from '../ai/agent.js';
import type { NetworkManager } from '../net/room.js';

// Resolve model URL relative to the Vite base so it works both on / and /hyper4/
const MODEL_URL = `${import.meta.env.BASE_URL}models/best/model.json`;

export class App {
  private game: Game | null = null;
  private board: BoardRenderer;
  private hud: HudRenderer;
  private lobby: LobbyUI;
  private gameEl: HTMLElement;
  private gameOverEl: HTMLElement;
  private gameOverMsg: HTMLElement;
  private localPlayer: PlayerId | null = null;
  private isHost = false;
  private network: NetworkManager | null = null;
  private mode: 'local' | 'online' = 'local';
  private aiPlayers = new Set<PlayerId>();
  private aiTimerHandle: ReturnType<typeof setTimeout> | null = null;
  // Default AI: tactical-random (won't block known threats without this).
  // Upgraded to tactical-CNN after async model load.
  private aiAgent: Agent = new TacticalAgent(randomAgent);
  private cnnLoaded = false;

  constructor() {
    this.gameEl = document.getElementById('game')!;
    this.gameOverEl = document.getElementById('game-over')!;
    this.gameOverMsg = document.getElementById('game-over-message')!;
    this.board = new BoardRenderer(document.getElementById('board')!);
    this.hud = new HudRenderer();
    this.lobby = new LobbyUI((action) => this.handleLobbyAction(action));

    document.getElementById('btn-new-game')!.addEventListener('click', () => {
      this.returnToLobby();
    });
  }

  private async handleLobbyAction(action: { type: string; roomCode?: string; aiPlayers?: Set<PlayerId> }): Promise<void> {
    if (action.type === 'local') {
      this.startLocalGame(action.aiPlayers ?? new Set());
    } else if (action.type === 'create') {
      await this.createOnlineGame();
    } else if (action.type === 'join' && 'roomCode' in action) {
      await this.joinOnlineGame(action.roomCode!);
    } else if (action.type === 'start') {
      this.startOnlineGame();
    }
  }

  private async startLocalGame(aiPlayers: Set<PlayerId>): Promise<void> {
    this.mode = 'local';
    this.localPlayer = 1;
    this.isHost = true;
    this.aiPlayers = aiPlayers;

    // Load the CNN agent on first local game with AI players.
    // Wrap in TacticalAgent so obvious tactical moves (win-now, block) are
    // always played regardless of what the CNN's policy says. If loading
    // fails we keep the default tactical-random agent.
    if (aiPlayers.size > 0 && !this.cnnLoaded) {
      this.cnnLoaded = true;
      const { loadCnnAgent } = await import('../ai/load-cnn-agent.js');
      const cnn = await loadCnnAgent(MODEL_URL);
      if (cnn) this.aiAgent = new TacticalAgent(cnn);
    }

    this.game = new Game({
      onStateChange: (state) => {
        this.render(state);
        this.scheduleAiMove(state);
      },
      onTurnTimeout: (pid) => this.onTimeout(pid),
      onGameOver: (winner) => this.onGameOver(winner),
    });

    this.board.setLocalPlayer(null); // Hot-seat for human players
    this.hud.setLocalPlayer(null);
    this.hud.setAiPlayers(aiPlayers);
    this.board.setActionCallback((action) => this.handleAction(action));
    this.lobby.hide();
    this.gameEl.hidden = false;
    this.gameOverEl.classList.remove('visible');
    this.game.start();
  }

  private scheduleAiMove(state: GameState): void {
    this.clearAiTimer();
    if (state.status !== 'playing') return;
    if (!this.aiPlayers.has(state.currentPlayer)) return;

    // Small delay so the human can see what's happening
    this.aiTimerHandle = setTimeout(() => {
      if (!this.game) return;
      const current = this.game.getState();
      if (current.status !== 'playing') return;
      if (!this.aiPlayers.has(current.currentPlayer)) return;

      const validActions = getValidActions(current, current.currentPlayer);
      if (validActions.length === 0) return;

      const action = this.aiAgent.pickAction(current, current.currentPlayer, validActions);
      this.game.submitAction(current.currentPlayer, action);
    }, 400);
  }

  private clearAiTimer(): void {
    if (this.aiTimerHandle !== null) {
      clearTimeout(this.aiTimerHandle);
      this.aiTimerHandle = null;
    }
  }

  private async createOnlineGame(): Promise<void> {
    const { createRoom } = await import('../net/room.js');
    this.mode = 'online';
    this.isHost = true;
    this.localPlayer = 1;

    this.network = createRoom((event) => {
      if (event.type === 'player-joined') {
        this.lobby.updatePlayers(event.connectedPlayers);
      } else if (event.type === 'state-update') {
        this.handleNetworkState(event.state);
      } else if (event.type === 'action-received') {
        this.game?.submitAction(event.playerId, event.action);
      }
    });

    this.lobby.showRoom(this.network.roomCode, true);
    this.lobby.updatePlayers([1]);
  }

  private async joinOnlineGame(roomCode: string): Promise<void> {
    const { joinRoom } = await import('../net/room.js');
    this.mode = 'online';
    this.isHost = false;

    let gameStarted = false;

    this.network = joinRoom(roomCode, (event) => {
      if (event.type === 'player-assigned') {
        this.localPlayer = event.playerId;
      } else if (event.type === 'player-joined') {
        this.lobby.updatePlayers(event.connectedPlayers);
      } else if (event.type === 'state-update') {
        if (!gameStarted && event.state.status === 'playing') {
          gameStarted = true;
          this.lobby.hide();
          this.gameEl.hidden = false;
          this.gameOverEl.classList.remove('visible');
          this.board.setLocalPlayer(this.localPlayer);
          this.hud.setLocalPlayer(this.localPlayer);
          this.board.setActionCallback((action) => this.handleAction(action));
        }
        this.handleNetworkState(event.state);
      } else if (event.type === 'game-over') {
        this.onGameOver(event.winner);
      }
    });

    this.lobby.showRoom(roomCode, false);
  }

  private startOnlineGame(): void {
    if (!this.network || !this.isHost) return;

    this.game = new Game({
      onStateChange: (state) => {
        this.render(state);
        this.network?.broadcastState(state);
      },
      onTurnTimeout: (pid) => this.onTimeout(pid),
      onGameOver: (winner) => {
        this.network?.broadcastGameOver(winner);
        this.onGameOver(winner);
      },
    });

    this.board.setLocalPlayer(this.localPlayer);
    this.hud.setLocalPlayer(this.localPlayer);
    this.board.setActionCallback((action) => this.handleAction(action));
    this.lobby.hide();
    this.gameEl.hidden = false;
    this.gameOverEl.classList.remove('visible');
    this.game.start();
  }

  private handleNetworkState(state: GameState): void {
    if (this.isHost) return;
    this.render(state);
    if (state.status === 'finished' && state.winner) {
      this.onGameOver(state.winner);
    }
  }

  private handleAction(action: Action): void {
    // Non-host online players: send action to host over the network
    if (this.mode === 'online' && !this.isHost) {
      if (this.network && this.localPlayer) {
        this.network.sendAction(this.localPlayer, action);
        this.board.clearSelection();
      }
      return;
    }

    // Local and host modes need a Game instance
    if (!this.game) return;
    const currentPlayer = this.game.getState().currentPlayer;

    // Block human input during AI turns
    if (this.aiPlayers.has(currentPlayer)) return;

    if (this.mode === 'local') {
      this.game.submitAction(currentPlayer, action);
    } else {
      this.game.submitAction(this.localPlayer!, action);
    }
    this.board.clearSelection();
  }

  private render(state: GameState): void {
    this.board.update(state);
    this.hud.update(state);
  }

  private onTimeout(playerId: PlayerId): void {
    // Turn skipped - already handled by Game controller
  }

  private onGameOver(winner: PlayerId | null): void {
    this.clearAiTimer();
    if (winner === null) {
      this.gameOverMsg.textContent = 'Draw!';
    } else {
      const names = ['', 'Red', 'Blue', 'Green', 'Yellow'];
      const isMe = winner === this.localPlayer;
      this.gameOverMsg.textContent = isMe && this.mode === 'online'
        ? 'You win!'
        : `${names[winner]} wins!`;
    }
    this.gameOverEl.classList.add('visible');
  }

  private returnToLobby(): void {
    this.clearAiTimer();
    this.game?.destroy();
    this.game = null;
    this.network?.disconnect();
    this.network = null;
    this.aiPlayers.clear();
    this.gameEl.hidden = true;
    this.gameOverEl.classList.remove('visible');
    this.lobby.show();
  }
}
