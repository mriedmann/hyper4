import type { PlayerId } from '../core/types.js';
import { PLAYER_COUNT } from '../core/types.js';

/**
 * Given the set of currently-connected human player IDs, return the set
 * of slots that will be filled by AI when the game starts.
 *
 * Player 1 (the host) is always human; they're always in `connected`
 * in practice, but we never include them in the AI set either way.
 */
export function computeAiSlots(connected: Set<PlayerId>): Set<PlayerId> {
  const ai = new Set<PlayerId>();
  for (let i = 2; i <= PLAYER_COUNT; i++) {
    const pid = i as PlayerId;
    if (!connected.has(pid)) ai.add(pid);
  }
  return ai;
}
