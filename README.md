# Hyper4

A fast-paced, mobile-first, 4-player strategy board game on a 5x5 grid. Place and move pieces to get 4-in-a-row before your opponents — with only 5 seconds per turn.

Supports local play (with AI opponents), peer-to-peer online multiplayer, and a headless mode for AI training.

**Play now: https://mriedmann.github.io/hyper4/**

> **Disclaimer:** This is an experimental project used to explore agentic software development. The codebase is primarily written by [Claude Code](https://claude.ai/claude-code). Expect rough edges.

## Rules

- 4 players take turns on a 5x5 grid with a strict **5-second timer** per turn
- Each player has **4 pieces** — first you place them, then you move them
- Get **4 of your pieces in a row** (horizontal, vertical, or diagonal) to win
- If you run out of time, your turn is **skipped**
- After **100 turns**, the board **shrinks** to 3x3 — any pieces on the outer ring are removed
- If the shrunk board is completely filled with no winner, the game ends in a **draw**

## Getting Started

```
npm install
npm run dev
```

## Documentation

- [SPECS.md](SPECS.md) — Game rules, architecture, and technical specification
- [CLAUDE.md](CLAUDE.md) — Development workflow and guidelines for contributors
- [training/README.md](training/README.md) — CNN-based AI training subproject
