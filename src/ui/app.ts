import type { GameState, PlayerId, Action } from '../core/types.js';
import { Game } from '../core/game.js';
import { getValidActions } from '../core/rules.js';
import { BoardRenderer } from './board.js';
import { HudRenderer } from './hud.js';
import { LobbyUI } from './lobby.js';
import { randomAgent } from '../ai/random-agent.js';
import { TacticalAgent } from '../ai/tactical-agent.js';
import type { Agent } from '../ai/agent.js';
import type { NetworkManager } from '../net/room.js';
import { computeAiSlots } from '../net/ai-slots.js';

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
  // Connected human PlayerIds (from the host's perspective; joiners get the
  // final AI set from the game-start message)
  private connectedPlayers = new Set<PlayerId>();
  // AI-controlled slots — determined at game-start, valid for both host and joiners
  private aiPlayers = new Set<PlayerId>();
  private aiTimerHandle: ReturnType<typeof setTimeout> | null = null;
  // Default AI: tactical-random. Upgraded to tactical-CNN after async model load.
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

  private async handleLobbyAction(action: { type: string; roomCode?: string }): Promise<void> {
    if (action.type === 'create') {
      await this.createRoom();
    } else if (action.type === 'join' && 'roomCode' in action) {
      await this.joinExistingRoom(action.roomCode!);
    } else if (action.type === 'start') {
      await this.startGameAsHost();
    }
  }

  private async createRoom(): Promise<void> {
    const { createRoom } = await import('../net/room.js');
    this.isHost = true;
    this.localPlayer = 1;
    this.connectedPlayers = new Set([1]);

    this.network = createRoom((event) => {
      if (event.type === 'player-joined') {
        this.connectedPlayers = new Set(event.connectedPlayers);
        this.lobby.updatePlayers(event.connectedPlayers);
      } else if (event.type === 'state-update') {
        this.handleNetworkState(event.state);
      } else if (event.type === 'action-received') {
        this.game?.submitAction(event.playerId, event.action);
      }
    });

    // Kick off CNN load in the background so it's ready by the time we start
    this.ensureCnnLoaded();

    this.lobby.showRoom(this.network.roomCode, true);
    this.lobby.updatePlayers([1]);
  }

  private async joinExistingRoom(roomCode: string): Promise<void> {
    const { joinRoom } = await import('../net/room.js');
    this.isHost = false;

    this.network = joinRoom(roomCode, (event) => {
      if (event.type === 'player-assigned') {
        this.localPlayer = event.playerId;
      } else if (event.type === 'player-joined') {
        this.lobby.updatePlayers(event.connectedPlayers);
      } else if (event.type === 'game-started') {
        this.aiPlayers = new Set(event.aiSlots);
        this.enterGame(event.state);
      } else if (event.type === 'state-update') {
        this.handleNetworkState(event.state);
      } else if (event.type === 'game-over') {
        this.onGameOver(event.winner);
      }
    });

    this.lobby.showRoom(roomCode, false);
  }

  private async startGameAsHost(): Promise<void> {
    if (!this.network || !this.isHost) return;

    // Ensure CNN is loaded before the first AI turn (safe even if already loaded)
    await this.ensureCnnLoaded();

    this.aiPlayers = computeAiSlots(this.connectedPlayers);

    this.game = new Game({
      onStateChange: (state) => {
        this.render(state);
        this.network?.broadcastState(state);
        this.scheduleAiMove(state);
      },
      onTurnTimeout: (pid) => this.onTimeout(pid),
      onGameOver: (winner) => {
        this.network?.broadcastGameOver(winner);
        this.onGameOver(winner);
      },
    });

    // Send game-start BEFORE game.start() so joiners receive the AI set before
    // the first state-update arrives. We need a pre-started state snapshot with
    // status='playing' so joiners don't get confused.
    const initialState = this.game.getState() as GameState;
    const startSnapshot: GameState = { ...initialState, status: 'playing', turnNumber: 1 };
    this.network.startGame(startSnapshot, [...this.aiPlayers]);
    this.game.start();
    this.enterGame(this.game.getState() as GameState);
  }

  private enterGame(state: GameState): void {
    this.board.setLocalPlayer(this.localPlayer);
    this.hud.setLocalPlayer(this.localPlayer);
    this.hud.setAiPlayers(this.aiPlayers);
    this.board.setActionCallback((action) => this.handleAction(action));
    this.lobby.hide();
    this.gameEl.hidden = false;
    this.gameOverEl.classList.remove('visible');
    this.render(state);
    // Trigger initial AI move if game starts on an AI turn (shouldn't normally
    // happen since player 1 is always human, but safe to handle)
    this.scheduleAiMove(state);
  }

  private async ensureCnnLoaded(): Promise<void> {
    if (this.cnnLoaded) return;
    this.cnnLoaded = true;
    const { loadCnnAgent } = await import('../ai/load-cnn-agent.js');
    const cnn = await loadCnnAgent(MODEL_URL);
    if (cnn) this.aiAgent = new TacticalAgent(cnn);
  }

  private scheduleAiMove(state: GameState): void {
    this.clearAiTimer();
    if (!this.isHost) return;
    if (state.status !== 'playing') return;
    if (!this.aiPlayers.has(state.currentPlayer)) return;

    // Small delay so humans can follow what's happening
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

  private handleNetworkState(state: GameState): void {
    if (this.isHost) return;
    // Joiners enter the game UI when the first playing state arrives (in case
    // a game-start message was missed; normally enterGame already ran)
    if (this.gameEl.hidden && state.status === 'playing') {
      this.enterGame(state);
    } else {
      this.render(state);
    }
    if (state.status === 'finished' && state.winner) {
      this.onGameOver(state.winner);
    }
  }

  private handleAction(action: Action): void {
    if (!this.localPlayer) return;

    // Non-host: route action through the host
    if (!this.isHost) {
      if (this.network) {
        this.network.sendAction(this.localPlayer, action);
        this.board.clearSelection();
      }
      return;
    }

    // Host: must have a game instance, and it must be the host's turn
    if (!this.game) return;
    const currentPlayer = this.game.getState().currentPlayer;
    if (currentPlayer !== this.localPlayer) return;
    if (this.aiPlayers.has(currentPlayer)) return; // shouldn't happen

    this.game.submitAction(this.localPlayer, action);
    this.board.clearSelection();
  }

  private render(state: GameState): void {
    this.board.update(state);
    this.hud.update(state);
  }

  private onTimeout(_playerId: PlayerId): void {
    // Turn skipped — already handled by Game controller
  }

  private onGameOver(winner: PlayerId | null): void {
    this.clearAiTimer();
    if (winner === null) {
      this.gameOverMsg.textContent = 'Draw!';
    } else {
      const names = ['', 'Red', 'Blue', 'Green', 'Yellow'];
      const isMe = winner === this.localPlayer;
      this.gameOverMsg.textContent = isMe ? 'You win!' : `${names[winner]} wins!`;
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
    this.connectedPlayers.clear();
    this.localPlayer = null;
    this.isHost = false;
    this.gameEl.hidden = true;
    this.gameOverEl.classList.remove('visible');
    this.lobby.show();
  }
}
