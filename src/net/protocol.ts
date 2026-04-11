import type { GameState, PlayerId, Action } from '../core/types.js';

export type NetMessage =
  | { type: 'player-assign'; playerId: PlayerId }
  | { type: 'game-start'; state: GameState }
  | { type: 'action-request'; action: Action; playerId: PlayerId }
  | { type: 'state-update'; state: GameState }
  | { type: 'game-over'; winner: PlayerId | null };
