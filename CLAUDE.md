# CLAUDE.md

This file provides project-specific guidance to Claude Code and other coding agents working in this repository.

## Project

Business Universe is a browser economic strategy/idle-tycoon built with React and TypeScript.

The current codebase already contains a config-driven production core, warehouse, construction resources, housing, population/workforce, bulk building, localization and animated UI assets.

The product direction is defined in:

- `DEVELOPMENT_ROADMAP.md` — staged development toward a compact card-based mini economic strategy inspired by production/population loops;
- `OPTIMIZATION.md` — staged performance work.

The intended release is deliberately smaller than Anno: connected chains, two population classes, needs and workforce, but no map, roads, ships, warfare or offline progress.

When the user requests a numbered stage from either file, implement exactly that stage and stop.

## Commands

```bash
npm run dev            # start Vite dev server
npm run typecheck      # tsc -b --pretty false
npm run lint           # eslint .
npm run format         # prettier --write .
npm run format:check   # prettier --check .
npm run i18n:check     # translation dictionary parity check
npm run build          # tsc -b && vite build
npm run preview        # preview production build
```

There is no test runner unless one is present in the current `package.json`. Do not assume roadmap work has already been implemented. Once tests exist, run `npm test` after meaningful domain changes.

Never claim a command passed without actually running it.

## Scope discipline

- Implement only what the user explicitly requested.
- A request for “stage N” means only that stage from the named document.
- Never self-select the next stage.
- Do not redesign unrelated UI, change game balance, add mechanics/resources/buildings, migrate libraries or add dependencies without a task requirement.
- Before coding, check whether the change touches persisted fields or user-facing text.
- If persisted fields change, bump `SAVE_SCHEMA_VERSION` and add a migration.
- If user-facing text changes, add keys to every supported locale and run `i18n:check`.
- If code and documentation disagree, inspect the implementation, trust the code and report the mismatch.
- Prefer the smallest coherent change that fully solves the request.

## Architecture

Dependency direction is one-way:

```text
React UI (FSD layers)
  → Zustand store/actions/selectors
  → pure domain functions and typed configs
  → serializable game data
```

### UI/FSD layers

- `src/app` — app composition, global lifecycle, game loop, autosave, global styles.
- `src/pages` — page-level composition and local view/tab state.
- `src/widgets` — large independent interface blocks.
- `src/features` — user operations that combine entities/store actions.
- `src/entities` — entity presentation such as building/resource UI.
- `src/shared` — reusable UI, formatting, i18n, icons and generic helpers.

Lower FSD layers must not import higher ones.

### Core layers

- `src/domain` — React-free game rules, configs, economy, production, population, warehouse and saves.
- `src/store` — the only mutable game state and actions.

Domain must not import React, Zustand, UI code or i18next.

## Store and rendering rules

- Components subscribe to the smallest state slice they need.
- Prefer primitive selectors over subscribing to whole mutable objects.
- `progressMs` changes every simulation step; heavy card shells and animated icons must not subscribe to it unless progress is visibly rendered there.
- Use `useShallow` for fixed small arrays of resource slots/flags/counts.
- Do not duplicate domain formulas in components or store actions.
- One action should commit one coherent state update.
- Reuse object references when nothing changed so Zustand subscribers can skip renders.
- Do not persist or update derived labels, percentages or formatted values.

## Config-driven game entities

Buildings, resources, recipes, construction costs, durations, capacities and workforce requirements are typed configs.

Adding an ordinary building must not require:

```ts
if (building.id === 'some_building') {
  // copied special production logic
}
```

Production must continue through shared domain functions driven by config.

Configs contain stable ids and game data, not translated display strings.

## Production invariants

- A cycle checks and consumes all inputs atomically.
- A building without required workers does not start.
- Outputs are delivered exactly once.
- If output cannot fit, hold the completed cycle as blocked; never drop or duplicate goods.
- Auto-sold outputs add the exact configured income.
- Several small ticks and one equivalent elapsed interval must produce the same domain result within existing safety limits.
- Housing/non-production buildings must not enter fake production cycles.

## Time handling and no offline progress

The visible game uses fixed-step simulation. Real elapsed time is accumulated and drained in safe simulation steps.

`getSafeDeltaMs` must reject invalid values and clamp abnormal gaps.

Offline progress is intentionally out of scope:

- hidden-tab time is not replayed;
- closed-game time produces nothing;
- returning to the game resumes from the saved state;
- do not add catch-up production, away rewards or ad-based offline accumulation.

## Persistence

The save flow must remain:

```text
parse → migrate known versions → sanitize with fallback → commit to store
```

Rules:

- never spread raw parsed JSON directly into state;
- reject or safely handle unknown future versions;
- bump the schema for persisted game-field changes;
- chain explicit migrations from supported older versions;
- keep language preference separate from the game save;
- never save on every frame or simulation tick;
- autosave and discrete user actions handle persistence.

## Localization

The UI uses `i18next`/`react-i18next`.

- Domain and store expose stable ids and typed payloads, never translated text.
- Translate at the presentation boundary.
- Every new building/resource/user-facing message needs keys in all supported locales.
- Dynamic sentences use interpolation, not concatenation that assumes one word order.
- Number formatting remains locale-aware.

## Visual performance

- Preserve working animations unless the requested optimization stage explicitly changes their implementation.
- First profile production builds with React Profiler and browser Performance tools.
- Do not scatter `React.memo`, `useMemo`, `useCallback` or `will-change` without a measured reason.
- Keep off-screen/hidden animations paused.
- Avoid nested backdrop captures and unnecessary SVG filters on weak devices.
- If an animation optimization harms appearance or FPS, revert that part rather than shipping a visual regression.
- Follow `OPTIMIZATION.md` one stage at a time.

## Platform boundary

Yandex Games integration must sit behind a narrow adapter:

- local development works without platform globals or iframe;
- SDK types do not leak into domain;
- components do not call platform SDK directly;
- loading, ads, language and cloud saves are coordinated by the adapter/application layer;
- ads must pause/resume the game safely.

## Required report after work

State:

- files changed;
- behavior changed;
- scenarios tested;
- commands actually run and their results;
- save schema impact;
- balance impact;
- known limitations;
- confirmation that no later stage was started.
