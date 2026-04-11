# Hyper4 - Game Specification

## Overview

Hyper4 is a fast-paced, mobile-first, 4-player strategy board game played on a 5x5 grid. Players take turns placing and moving pieces with a strict 5-second time limit per turn. The first player to align 4 of their pieces in a row wins.

## Game Rules

### Board

- 5x5 grid (25 cells)
- Each cell is either empty or occupied by exactly one player's piece
- Coordinates are expressed as `(row, col)` with `(0,0)` at the top-left

### Players

- Exactly 4 players, identified as Player 1 through Player 4
- Players are assigned colors: Red (1), Blue (2), Green (3), Yellow (4)
- Turn order is fixed: 1 -> 2 -> 3 -> 4 -> 1 -> ...

### Phases

Each player has two phases, determined by how many pieces they have on the board:

1. **Placing phase** (0-3 pieces placed): The player places a new piece on any empty cell.
2. **Moving phase** (4 pieces placed): The player picks up one of their own pieces and places it on any empty cell. The destination is unrestricted (not limited to adjacent cells).

A player transitions from placing to moving permanently once they have placed their 4th piece.

### Actions

There are exactly two action types:

- **Place**: `{ type: 'place', target: Pos }` - Put a new piece on an empty cell. Only valid during placing phase.
- **Move**: `{ type: 'move', from: Pos, target: Pos }` - Pick up own piece at `from`, place it on empty cell at `target`. Only valid during moving phase. `from` and `target` must differ.

### Turn Timer

- Each turn has a strict 5-second time limit (5000ms)
- If the timer expires before the player submits an action, the turn is **skipped** (no piece is placed or moved)
- The timer resets at the start of each turn

### Win Condition

- A player wins by having 4 of their pieces in a consecutive line
- Lines can be horizontal, vertical, or diagonal
- Win is checked immediately after each action (place or move)
- On a 5x5 board, there are 32 possible winning lines:
  - 10 horizontal (5 rows x 2 windows of length 4)
  - 10 vertical (5 columns x 2 windows of length 4)
  - 12 diagonal (6 down-right + 6 down-left windows of length 4)
- If a move creates a winning line, the game ends immediately. The current player is the winner, even though `currentPlayer` has already advanced to the next player in the state.

### Draw / Stalemate

- There is no explicit draw condition
- Games that exceed a maximum turn count (default 1000 in headless mode) are considered draws (`winner: null`)
- In practice, the moving phase ensures the game state keeps changing

### Disconnection (Online)

- If a player disconnects during an online game, their turns are auto-skipped
- If the host disconnects, the game ends (no host migration)

## Game State

The canonical game state contains:

| Field           | Type              | Description                                      |
|-----------------|-------------------|--------------------------------------------------|
| `board`         | `CellValue[][]`   | 5x5 grid, `0` = empty, `1-4` = player piece      |
| `players`       | `PlayerState[]`   | Array of 4 player states                          |
| `currentPlayer` | `PlayerId`        | Which player's turn it is (1-4)                   |
| `turnStartedAt` | `number`          | Timestamp (ms) when the current turn began         |
| `turnTimeLimit`  | `number`          | Turn duration in ms (5000 for normal play, 0 to disable) |
| `winner`        | `PlayerId | null` | Winner if game is finished, otherwise null         |
| `turnNumber`    | `number`          | Increments after each turn (action or skip)        |
| `status`        | `GameStatus`      | `'waiting'`, `'playing'`, or `'finished'`          |

`PlayerState` contains:

| Field          | Type       | Description                           |
|----------------|------------|---------------------------------------|
| `id`           | `PlayerId` | Player identifier (1-4)               |
| `piecesPlaced` | `number`   | Number of pieces placed so far (0-4)  |
| `connected`    | `boolean`  | Whether the player is connected       |

The player's phase is derived: `piecesPlaced < 4` means placing, otherwise moving.

## State Transitions

All state transitions are **immutable** - every action or skip returns a new state object.

### On valid action:
1. Apply the action to the board (place or move piece)
2. Increment `piecesPlaced` if placing
3. Check for win condition
4. If win: set `winner`, set `status` to `'finished'`
5. Increment `turnNumber`
6. Advance `currentPlayer` to next player (1->2->3->4->1)
7. Reset `turnStartedAt`

### On timeout (skip):
1. Increment `turnNumber`
2. Advance `currentPlayer` to next player
3. Reset `turnStartedAt`
4. Board and player states remain unchanged

## Game Modes

### Local (Hot-Seat)

- All players share a single device
- The board accepts input from whoever's turn it is
- Any player slot can be toggled between Human and AI
- Default: Player 1 human, Players 2-4 AI
- AI players use a configurable `Agent` (currently random)
- AI moves are delayed by 400ms for visibility

### Online (P2P)

- One player creates a room (becomes host, assigned Player 1)
- Other players join via a 6-character room code
- All 4 players must be connected before the game can start
- Communication is peer-to-peer via WebRTC (PeerJS for signaling)

### Headless (AI Training)

- No browser, no DOM, no timers
- Pure synchronous game loop
- All 4 player slots filled by `Agent` implementations
- Designed for high throughput (thousands of games per second)

## Architecture

### Layer Separation

The codebase is divided into four layers with strict dependency rules:

```
core/    Pure game logic. Zero DOM dependencies. Importable in Node.js.
ai/      Agent interface and game runner. Depends on core/ only.
ui/      Browser rendering and interaction. Depends on core/.
net/     P2P networking. Depends on core/.
```

**Hard rule**: `core/` and `ai/` must never import from `ui/` or `net/`.

### Core (`src/core/`)

- `types.ts` - All shared type definitions and constants
- `game-state.ts` - State creation, cloning, serialization (JSON)
- `rules.ts` - Move validation, action application, win detection
- `game.ts` - Game controller with turn timer (event-driven)

### AI (`src/ai/`)

- `agent.ts` - `Agent` interface: `pickAction(state, playerId, validActions) => Action`
- `random-agent.ts` - Baseline agent that picks a random valid action
- `runner.ts` - `GameRunner` for headless batch execution

The `Agent` interface is synchronous. Agents receive the full readonly game state, their player ID, and a pre-computed list of valid actions. They return one action.

### UI (`src/ui/`)

- `board.ts` - CSS Grid board rendering, touch interaction
- `hud.ts` - Timer bar, player indicators, turn info
- `lobby.ts` - Room creation/joining, player setup for local games
- `app.ts` - Top-level orchestrator connecting all layers

Touch interaction:
- **Placing phase**: Tap any empty cell to place a piece
- **Moving phase**: Tap own piece to select it (highlighted), then tap empty cell to move. Tap same piece to deselect. Tap different own piece to switch selection.

### Networking (`src/net/`)

- `protocol.ts` - Network message type definitions
- `room.ts` - PeerJS room management, host authority logic

## Network Protocol

The host is authoritative. All game logic runs on the host.

### Messages

| Message           | Direction       | Description                           |
|-------------------|-----------------|---------------------------------------|
| `player-assign`   | Host -> Joiner  | Assigns a PlayerId to a newly joined peer |
| `game-start`      | Host -> All     | (reserved, currently unused)          |
| `action-request`  | Joiner -> Host  | Joiner submits an action for validation |
| `state-update`    | Host -> All     | Full game state broadcast after each turn |
| `game-over`       | Host -> All     | Declares the winner                   |

### Flow

1. Host creates a PeerJS peer with ID `hyper4-{roomCode}`
2. Joiners connect to that peer ID
3. On connection, host assigns next available PlayerId and sends `player-assign`
4. Host starts the game and broadcasts `state-update` with the initial playing state
5. Joiners detect game start from the first `state-update` with `status === 'playing'`
6. On each turn:
   - If it's the host's turn: host validates and applies locally, broadcasts `state-update`
   - If it's a joiner's turn: joiner sends `action-request`, host validates, applies, broadcasts `state-update`
7. Full state is broadcast after every turn (~300 bytes). This eliminates desync.

## Constants

| Constant       | Value | Description                       |
|----------------|-------|-----------------------------------|
| `BOARD_SIZE`   | 5     | Grid dimensions (5x5)            |
| `MAX_PIECES`   | 4     | Pieces per player                 |
| `TURN_TIME_MS` | 5000  | Turn time limit in milliseconds   |
| `PLAYER_COUNT` | 4     | Number of players                 |

## Technology

| Component   | Technology                                   |
|-------------|----------------------------------------------|
| Language    | TypeScript (strict mode)                     |
| Build       | Vite                                          |
| Test        | Vitest                                        |
| Rendering   | Plain HTML/CSS/SVG (no framework)            |
| Networking  | PeerJS (WebRTC with cloud signaling server)  |
| Hosting     | GitHub Pages (auto-deploy via GitHub Actions) |
| Headless    | tsx (Node.js, zero browser dependencies)     |
