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

### Board Shrink

To prevent endless games, the board shrinks after turn 100:

- At the start of turn 101, the top row and right column become **blocked**
- Blocked cells cannot be targeted by place or move actions
- Any pieces on cells that become blocked are **removed** from the board (the player's `piecesPlaced` decreases accordingly, potentially returning them to placing phase)
- The shrink reduces the playable area from 5x5 (25 cells) to 4x4 (16 cells)
- The blocked cells are: all cells where `row === 0 || col === 4` (9 cells total)

### Draw Detection

After the board shrinks, a draw check is performed:

- If no player has won and no empty (non-blocked) cells remain on the board, the game ends in a **draw** (`winner: null`, `status: 'finished'`)
- This can happen when all 16 inner cells are occupied by pieces from different players after the shrink
- Draw is also checked after each subsequent action on the shrunk board: if a move fills the last empty cell without creating a 4-in-a-row, the game is a draw

### Disconnection (Online)

- If a player disconnects during an online game, their turns are auto-skipped
- If the host disconnects, the game ends (no host migration)

## Game State

The canonical game state contains:

| Field           | Type              | Description                                      |
|-----------------|-------------------|--------------------------------------------------|
| `board`         | `CellValue[][]`   | 5x5 grid, `0` = empty, `1-4` = player piece      |
| `blocked`       | `boolean[][]`     | 5x5 grid, `true` = cell is blocked (after shrink) |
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
5. If no win: check for draw (no empty non-blocked cells remain)
6. If draw: set `winner` to `null`, set `status` to `'finished'`
7. Increment `turnNumber`
8. If `turnNumber` equals `SHRINK_AFTER_TURN + 1` (101): apply board shrink, then check win/draw again
9. Advance `currentPlayer` to next player (1->2->3->4->1)
10. Reset `turnStartedAt`

### On board shrink:
1. Mark top row and right column cells as blocked (`row === 0 || col === 4`)
2. For each blocked cell that contains a piece: remove the piece and decrement that player's `piecesPlaced`
3. Check for win condition (a shrink may leave a player with 4-in-a-row on the playable area)
4. If no win: check for draw (no empty non-blocked cells remain)

### On timeout (skip):
1. Increment `turnNumber`
2. If `turnNumber` equals `SHRINK_AFTER_TURN + 1` (101): apply board shrink, then check win/draw
3. Advance `currentPlayer` to next player
4. Reset `turnStartedAt`
5. Board and player states remain unchanged (except for shrink effects)

## Game Modes

### Play Mode (Online with optional AI fill)

There is a single play mode. The game always has 4 slots; any slot not occupied by a human is filled by an AI agent.

- The host creates a room and receives a 6-character room code
- Other humans can join via the room code (up to 3 joiners, since the host is always player 1)
- The host can start the game at any time. All unfilled slots become AI players
- For solo play (1 human + 3 AI), the host simply starts immediately without sharing the code
- AI players run on the host (the host is authoritative over the game state) and use a **tactical agent** that:
  1. If a winning move (4-in-a-row) exists for the current player, plays it
  2. Otherwise, if any opponent has a winning move available on their next turn, plays a move that blocks it
  3. Otherwise, delegates to an inner agent (the trained CNN if a bundled model is available, otherwise random)
- The CNN model (`public/models/best/`) and TensorFlow.js library are loaded dynamically on first game start (not at initial page load) to keep the initial bundle small
- AI moves are delayed by 400ms for visibility
- Communication is peer-to-peer via WebRTC (PeerJS for signaling)
- Joiners see AI-controlled slots in the lobby as soon as the host starts the game (marked "AI" in the HUD)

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
- `tactical-agent.ts` - Wraps an inner agent with one-ply tactical lookahead (win-now / block-opponent)
- `runner.ts` - `GameRunner` for headless batch execution
- `encoding.ts` - State/action encoding for ML models (pure TypeScript, no ML dependencies)
- `cnn-agent.ts` - Agent backed by a TensorFlow.js model; only imported when a CNN model is loaded (avoids pulling TF.js into headless/Node.js usage)
- `load-cnn-agent.ts` - Async helper that dynamically imports TF.js and loads the bundled model from a URL

The `Agent` interface is synchronous. Agents receive the full readonly game state, their player ID, and a pre-computed list of valid actions. They return one action.

### UI (`src/ui/`)

- `board.ts` - CSS Grid board rendering, touch interaction
- `hud.ts` - Timer bar, player indicators, turn info
- `lobby.ts` - Room creation/joining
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
| `lobby-update`    | Host -> All     | Informs joiners which slots are human-connected vs still open |
| `game-start`      | Host -> All     | Sent when the host starts the game; includes the set of AI-filled slots |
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
| `SHRINK_AFTER_TURN` | 100 | Board shrinks after this turn number |

## CNN Training Subproject (`training/`)

A self-contained subproject for training CNN-based agents to play Hyper4 using an evolutionary strategy. Uses TensorFlow.js for both training (Node.js) and inference (browser).

### State Encoding

The board state is encoded as a tensor suitable for CNN input:

- Shape: `[5, 5, 7]` — a 5x5 spatial grid with 7 feature planes
- Plane 0: current player's pieces (1 where the current player has a piece, 0 elsewhere)
- Plane 1: next player's pieces
- Plane 2: player after next's pieces
- Plane 3: last player's pieces
- Plane 4: current player's phase (all 1s if in moving phase, all 0s if in placing phase)
- Plane 5: blocked cells (1 where a cell is blocked after shrink, 0 elsewhere)
- Plane 6: turn progress (`turnNumber / 100` broadcast across the grid — gives the network awareness of pre/post-shrink phase)

This relative encoding (from the perspective of the current player) means the network doesn't need to learn separate strategies per player slot.

### Action Encoding

Actions are encoded as indices into a flat action space:

- **Place actions**: indices 0-24, mapping to board positions `row * 5 + col`
- **Move actions**: indices 25-624, mapping to `25 + from_index * 24 + to_offset` where `from_index` is the source cell index and `to_offset` enumerates the 24 other cells

The network outputs a probability distribution over all action indices. Invalid actions are masked to zero and the distribution is renormalized before sampling.

### Network Architecture

A small CNN appropriate for the 5x5 board:

- Input: `[5, 5, 7]`
- Conv2D (16 filters, 3x3, ReLU, same padding)
- Conv2D (32 filters, 3x3, ReLU, same padding)
- Flatten
- Dense (64, ReLU)
- Dense (action_space_size, softmax)

The architecture is intentionally small for fast inference in the browser.

### Evolutionary Training

Training uses a simple evolutionary strategy (no backpropagation through gameplay):

1. **Population**: maintain N agents (each with their own CNN weights)
2. **Evaluation**: each agent is wrapped in a `TacticalAgent` and plays multiple games against a mix of tactical-random agents and other population members. Training against the same tactical layer the deployed agent will use means the CNN learns to complement it rather than duplicate it.
3. **Fitness**: weighted score across games — win = 1.0, draw = 0.25, loss = 0
4. **Selection**: top K agents survive to the next generation
5. **Mutation**: survivors are cloned with Gaussian noise added to weights
6. **Elitism**: the best-ever agent (highest fitness across all generations) is preserved and carried forward, re-evaluated each generation so its fitness doesn't become stale
7. **Iteration**: repeat until convergence or generation limit

During training, CNN agents may use softmax sampling with a configurable temperature (default 0.3) instead of greedy argmax, which helps explore the policy space. The deployed agent uses greedy argmax.

This approach is chosen because:
- The game has no differentiable reward signal (win/lose)
- It requires no replay buffer or complex RL infrastructure
- It parallelizes trivially across games
- It produces agents that generalize well against diverse opponents

### Exported Model

Trained models are exported in TensorFlow.js `LayersModel` format (a `model.json` + weight shards). These can be loaded directly in the browser via `tf.loadLayersModel()` to power the in-game AI opponent.

### Integration with Game

The CNN agent implements the same `Agent` interface as all other agents:
```
pickAction(state, playerId, validActions) => Action
```

It encodes the state, runs a forward pass, masks invalid actions, and returns the highest-probability valid action. The `predict()` call in TensorFlow.js is synchronous, so the `Agent` interface does not need to change.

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
| ML          | TensorFlow.js (Node.js training + browser inference) |
