import type { GameState, PlayerId, Action } from '../core/types.js';

export interface Agent {
  name: string;
  pickAction(state: Readonly<GameState>, playerId: PlayerId, validActions: Action[]): Action;
}
