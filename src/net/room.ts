import Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import type { GameState, PlayerId, Action } from '../core/types.js';
import type { NetMessage } from './protocol.js';
import { PLAYER_COUNT } from '../core/types.js';

export type NetworkEvent =
  | { type: 'player-joined'; connectedPlayers: PlayerId[] }
  | { type: 'player-assigned'; playerId: PlayerId }
  | { type: 'game-started'; state: GameState; aiSlots: PlayerId[] }
  | { type: 'state-update'; state: GameState }
  | { type: 'game-over'; winner: PlayerId | null }
  | { type: 'action-received'; playerId: PlayerId; action: Action };

export interface NetworkManager {
  roomCode: string;
  /** Host-only: broadcast that the game is starting. aiSlots are the PlayerIds that the host will play as AI. */
  startGame(state: GameState, aiSlots: PlayerId[]): void;
  broadcastState(state: GameState): void;
  broadcastGameOver(winner: PlayerId | null): void;
  sendAction(playerId: PlayerId, action: Action): void;
  disconnect(): void;
}

const PEER_PREFIX = 'hyper4-';

function generateRoomCode(): string {
  return Math.random().toString(36).substring(2, 8);
}

export function createRoom(onEvent: (event: NetworkEvent) => void): NetworkManager {
  const roomCode = generateRoomCode();
  const peerId = PEER_PREFIX + roomCode;
  const peer = new Peer(peerId);

  const connections = new Map<string, { conn: DataConnection; playerId: PlayerId }>();
  let nextPlayerId = 2 as PlayerId;

  const getConnectedPlayers = (): PlayerId[] => {
    const players: PlayerId[] = [1];
    for (const { playerId } of connections.values()) {
      players.push(playerId);
    }
    return players.sort();
  };

  const broadcast = (msg: NetMessage) => {
    for (const { conn } of connections.values()) {
      conn.send(msg);
    }
  };

  const announceLobby = () => {
    const connectedPlayers = getConnectedPlayers();
    // Notify host UI
    onEvent({ type: 'player-joined', connectedPlayers });
    // Notify all joiners so they can see who else is in the room
    broadcast({ type: 'lobby-update', connectedPlayers });
  };

  peer.on('connection', (conn) => {
    if (nextPlayerId > PLAYER_COUNT) {
      conn.close();
      return;
    }

    const playerId = nextPlayerId as PlayerId;
    nextPlayerId = (nextPlayerId + 1) as PlayerId;

    conn.on('open', () => {
      connections.set(conn.peer, { conn, playerId });
      conn.send({ type: 'player-assign', playerId } satisfies NetMessage);
      announceLobby();
    });

    conn.on('data', (data) => {
      const msg = data as NetMessage;
      if (msg.type === 'action-request') {
        const entry = connections.get(conn.peer);
        if (entry && entry.playerId === msg.playerId) {
          onEvent({ type: 'action-received', playerId: msg.playerId, action: msg.action });
        }
      }
    });

    conn.on('close', () => {
      connections.delete(conn.peer);
      announceLobby();
    });
  });

  return {
    roomCode,
    startGame(state: GameState, aiSlots: PlayerId[]) {
      broadcast({ type: 'game-start', state, aiSlots });
    },
    broadcastState(state: GameState) {
      broadcast({ type: 'state-update', state });
    },
    broadcastGameOver(winner: PlayerId | null) {
      broadcast({ type: 'game-over', winner });
    },
    sendAction() {
      // Host doesn't send actions to itself
    },
    disconnect() {
      for (const { conn } of connections.values()) {
        conn.close();
      }
      peer.destroy();
    },
  };
}

export function joinRoom(
  roomCode: string,
  onEvent: (event: NetworkEvent) => void
): NetworkManager {
  const peer = new Peer();
  let hostConn: DataConnection | null = null;

  peer.on('open', () => {
    const conn = peer.connect(PEER_PREFIX + roomCode, { reliable: true });

    conn.on('open', () => {
      hostConn = conn;
    });

    conn.on('data', (data) => {
      const msg = data as NetMessage;
      if (msg.type === 'player-assign') {
        onEvent({ type: 'player-assigned', playerId: msg.playerId });
      } else if (msg.type === 'lobby-update') {
        onEvent({ type: 'player-joined', connectedPlayers: msg.connectedPlayers });
      } else if (msg.type === 'game-start') {
        onEvent({ type: 'game-started', state: msg.state, aiSlots: msg.aiSlots });
      } else if (msg.type === 'state-update') {
        onEvent({ type: 'state-update', state: msg.state });
      } else if (msg.type === 'game-over') {
        onEvent({ type: 'game-over', winner: msg.winner });
      }
    });

    conn.on('close', () => {
      hostConn = null;
    });
  });

  return {
    roomCode,
    startGame() {
      // Only host starts the game
    },
    broadcastState() {
      // Only host broadcasts
    },
    broadcastGameOver() {
      // Only host broadcasts
    },
    sendAction(playerId: PlayerId, action: Action) {
      hostConn?.send({ type: 'action-request', playerId, action } satisfies NetMessage);
    },
    disconnect() {
      hostConn?.close();
      peer.destroy();
    },
  };
}
