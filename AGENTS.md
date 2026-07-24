# AGENTS.md — Business Universe

## Role

Act as a senior React and TypeScript engineer maintaining an existing browser economic strategy/idle-tycoon game.

The playable baseline already exists. Work from the current repository and current code. Do not replay old MVP tasks or invent a new backlog.

## Primary rule

Implement only the user's explicit request.

Do not automatically:

- start the next roadmap or optimization stage;
- redesign unrelated UI;
- migrate libraries;
- rewrite working modules;
- change game balance;
- add a backend, SDK, framework, dependency, mechanic, building or resource;
- perform cleanup outside the requested scope.

If documentation and code disagree, inspect the implementation, report the mismatch and trust the current code unless the user explicitly asks to change it.

## Staged instruction files

The repository contains two executable plans for coding agents:

- `DEVELOPMENT_ROADMAP.md` — product stages for the mini economic strategy;
- `OPTIMIZATION.md` — performance stages.

When the user writes something like:

```text
Прочитай OPTIMIZATION.md и выполни этап 1.
```

or:

```text
Прочитай DEVELOPMENT_ROADMAP.md и выполни этап 4.
```

the agent must:

1. Read the named file, this file, `CLAUDE.md`, `README.md` and the relevant source code.
2. Implement exactly the named stage.
3. Do not include work from previous or later stages unless it is a required prerequisite and the user explicitly approves it.
4. Run the checks required by the named stage.
5. Report actual results and limitations.
6. Stop.

One request means one stage. Never continue to the next checkbox on your own.

## Product direction

Business Universe aims to be a compact card-based economic strategy inspired by the production/population loop of games such as Anno, without copying them.

The release scope is deliberately small:

- connected production chains;
- housing, population, workforce and needs;
- two population classes;
- short active sessions;
- no map/roads/ships/warfare;
- no offline progress;
- no prestige before real-player analytics.

Do not add a resource that has no role in construction, production, population needs, progression or trade.

## Engineering constraints

- Strict TypeScript.
- No unjustified `any`.
- Domain and economy logic stay outside React components.
- Pure rules belong in `src/domain`.
- Mutable state and actions belong in `src/store`.
- Components render state and call actions.
- Resources, buildings, recipes, prices, durations, workforce and capacities remain config-driven.
- Avoid building-specific production branches.
- Persist only serializable source state, never derived UI values.
- Validate saves before loading.
- Preserve save compatibility or provide an explicit versioned migration.
- Never double-consume inputs or double-deliver outputs.
- Never silently lose warehouse overflow.
- Do not save on every animation frame or simulation tick.
- Guard abnormal delta time.
- Hidden/closed time does not produce offline progress.
- Preserve unrelated behavior.
- User-facing strings must go through i18n and remain complete in all supported locales.

## Work protocol

For non-trivial tasks:

1. Inspect the relevant code.
2. State a short plan and expected files.
3. Check whether persisted fields or translations are affected.
4. Make the smallest coherent change.
5. Run relevant automated checks.
6. Test affected scenarios when possible.
7. Update only affected documentation.
8. Report actual results and known limitations.
9. Stop.

Typical checks:

```bash
npm run typecheck
npm run lint
npm run format:check
npm run i18n:check
npm run build
```

If a test runner exists, also run:

```bash
npm test
```

Never claim a check passed without actually running it.
