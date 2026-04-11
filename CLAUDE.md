# Hyper4 - Development Guidelines

## BDD/TDD Workflow

When implementing new requirements, follow this strict workflow:

1. **Update SPECS.md first** — add the new requirement to the specs document
2. **Check for conflicts** — verify the new requirement doesn't conflict with existing requirements. Flag any conflicts before proceeding.
3. **Write test cases** — add tests that cover the new requirement (tests should fail initially)
4. **Implement** — only then start the actual implementation to make the tests pass

Specs are the source of truth. Never start coding a new feature without updating SPECS.md first.

## Architecture Rules

- `src/core/` and `src/ai/` must **never** import from `src/ui/` or `src/net/`
- Core game logic must remain runnable in Node.js with zero DOM dependencies
- All state transitions are immutable (return new state objects)

## Key Commands

- `npm run dev` — start local dev server
- `npm test` — run tests (vitest)
- `npm run headless` — run headless AI games
- `npx tsc --noEmit` — type check

## Deployment

- GitHub Pages, auto-deploys on push to `main` via GitHub Actions
- Live at: https://mriedmann.github.io/hyper4/
