/**
 * Этап 7 (OPTIMIZATION.md): reproducible, UI-free stress scenario for the
 * simulation tick, so a real hotspot can be confirmed (or ruled out) before
 * any domain code is touched.
 *
 * The game currently ships 7 production buildings + 2 housing buildings — far
 * short of the "25/50/100 production buildings" scenarios this stage asks
 * for. Rather than editing the real, checked-in game content (which would be
 * a product change, out of scope here), this script temporarily augments the
 * live `BUILDINGS`/`BUILDING_IDS` objects in-process with synthetic building
 * configs of the same shape, runs the untouched `advanceAllBuildings` /
 * `allocateWorkforce` against them, then removes the synthetic entries again.
 * `src/domain/buildings.ts` itself is never written to.
 *
 * Run with: `npm run bench:production`
 */

import { BUILDINGS, BUILDING_IDS } from '../../src/domain/buildings';
import { RESOURCE_IDS } from '../../src/domain/resources';
import { SIMULATION_STEP_MS } from '../../src/domain/constants';
import { createInitialAutoSell, createInitialWarehouse } from '../../src/domain/initialState';
import { advanceAllBuildings } from '../../src/domain/production';
import { allocateWorkforce } from '../../src/domain/population';
import { addResources, removeResources } from '../../src/domain/warehouse';

const REAL_BUILDING_IDS = [...BUILDING_IDS];
const REAL_PRODUCTION_IDS = REAL_BUILDING_IDS.filter((id) => BUILDINGS[id].outputs.length > 0);

/** Deterministic 0..range-1 spread from a string id — no randomness, so the
 * scenario (and therefore the measurement) is exactly reproducible. */
function hashIndex(id, range) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % range;
}

function makeSyntheticBuildingConfig(index) {
  const id = `bench_synthetic_${index}`;
  const classId = index % 2 === 0 ? 'settler' : 'artisan';
  const outputResource = RESOURCE_IDS[index % RESOURCE_IDS.length];
  const inputResource = RESOURCE_IDS[(index + 3) % RESOURCE_IDS.length];
  // ~75% behave like factories (an input recipe), ~25% like raw-material
  // producers (no input) — roughly the current game's own mix.
  const hasInput = index % 4 !== 0;

  return {
    id,
    emoji: '🧪',
    category: hasInput ? 'factory' : 'raw_material',
    constructionCost: { money: 100, resources: [] },
    costGrowthRate: 1.07,
    cycleDurationMs: 4_000 + (index % 6) * 1_000,
    inputs: hasInput ? [{ resourceId: inputResource, amount: 2 + (index % 5) }] : [],
    outputs: [{ resourceId: outputResource, amount: 3 + (index % 4) }],
    workforce: { populationClassId: classId, required: 1 + (index % 3) },
  };
}

/** Adds `count` synthetic production buildings directly into the live
 * `BUILDINGS`/`BUILDING_IDS` singletons so the real domain functions (which
 * import those constants directly, not as parameters) see them unmodified. */
function addSyntheticBuildings(count) {
  const ids = [];

  for (let i = 0; i < count; i += 1) {
    const config = makeSyntheticBuildingConfig(i);
    BUILDINGS[config.id] = config;
    ids.push(config.id);
  }

  BUILDING_IDS.push(...ids);
  return ids;
}

/** Restores `BUILDINGS`/`BUILDING_IDS` to the real, checked-in game content. */
function removeSyntheticBuildings(ids) {
  for (const id of ids) {
    delete BUILDINGS[id];
  }

  BUILDING_IDS.length = 0;
  BUILDING_IDS.push(...REAL_BUILDING_IDS);
}

/**
 * Builds one mixed, deterministic scenario for a target total number of
 * production buildings: bulk owned counts, a warehouse mixing near-full and
 * moderately-full slots, autosell enabled for a third of resources, and
 * housing sized to staff roughly two thirds of total workforce demand (so
 * both the staffed and the `waiting_for_workers` branch get exercised).
 */
function buildScenario(targetProductionBuildingCount) {
  const extraNeeded = Math.max(0, targetProductionBuildingCount - REAL_PRODUCTION_IDS.length);
  const syntheticIds = addSyntheticBuildings(extraNeeded);
  const allProductionIds = [...REAL_PRODUCTION_IDS, ...syntheticIds];

  const ownedBuildings = {};
  let settlerDemand = 0;
  let artisanDemand = 0;

  for (const id of allProductionIds) {
    const config = BUILDINGS[id];
    const ownedCount = 20 + hashIndex(id, 60);
    ownedBuildings[id] = { id, ownedCount, progressMs: 0, isCycleActive: false, status: 'idle' };

    if (config.workforce) {
      const demand = config.workforce.required * ownedCount;

      if (config.workforce.populationClassId === 'settler') {
        settlerDemand += demand;
      } else {
        artisanDemand += demand;
      }
    }
  }

  const settlerHouseCapacity = BUILDINGS.settler_house.housing.capacity;
  const artisanHouseCapacity = BUILDINGS.artisan_house.housing.capacity;
  const settlerHouseCount = Math.max(1, Math.ceil((settlerDemand * 0.65) / settlerHouseCapacity));
  const artisanHouseCount = Math.max(1, Math.ceil((artisanDemand * 0.65) / artisanHouseCapacity));

  ownedBuildings.settler_house = {
    id: 'settler_house',
    ownedCount: settlerHouseCount,
    progressMs: 0,
    isCycleActive: false,
    status: 'idle',
  };
  ownedBuildings.artisan_house = {
    id: 'artisan_house',
    ownedCount: artisanHouseCount,
    progressMs: 0,
    isCycleActive: false,
    status: 'idle',
  };

  const warehouse = createInitialWarehouse();
  const autoSell = createInitialAutoSell();

  RESOURCE_IDS.forEach((resourceId, index) => {
    const capacity = warehouse[resourceId].capacity;
    // Alternate near-full / moderately-full so both "plenty of room" and
    // "about to block on output" paths run across the tick loop.
    warehouse[resourceId] = {
      ...warehouse[resourceId],
      amount: Math.floor(capacity * (index % 2 === 0 ? 0.92 : 0.55)),
    };
    autoSell[resourceId] = index % 3 === 0;
  });

  const gameData = { money: 50_000, warehouse, ownedBuildings, autoSell };
  return { gameData, syntheticIds, allProductionIds };
}

function percentile(sortedDurations, p) {
  const index = Math.min(sortedDurations.length - 1, Math.floor(sortedDurations.length * p));
  return sortedDurations[index];
}

function summarize(durations) {
  const sorted = [...durations].sort((a, b) => a - b);
  const total = durations.reduce((sum, value) => sum + value, 0);

  return {
    avg: total / durations.length,
    median: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    max: sorted[sorted.length - 1],
    total,
  };
}

const WARMUP_ITERATIONS = 300;
const TIMED_ITERATIONS = 2_000;

function runTickBenchmark(gameDataInitial) {
  let gameData = gameDataInitial;

  for (let i = 0; i < WARMUP_ITERATIONS; i += 1) {
    gameData = advanceAllBuildings(gameData, SIMULATION_STEP_MS).gameData;
  }

  const durations = new Array(TIMED_ITERATIONS);

  for (let i = 0; i < TIMED_ITERATIONS; i += 1) {
    const start = performance.now();
    const result = advanceAllBuildings(gameData, SIMULATION_STEP_MS);
    durations[i] = performance.now() - start;
    gameData = result.gameData;
  }

  return summarize(durations);
}

function runWorkforceBenchmark(ownedCounts) {
  for (let i = 0; i < WARMUP_ITERATIONS; i += 1) {
    allocateWorkforce(ownedCounts);
  }

  const durations = new Array(TIMED_ITERATIONS);

  for (let i = 0; i < TIMED_ITERATIONS; i += 1) {
    const start = performance.now();
    allocateWorkforce(ownedCounts);
    durations[i] = performance.now() - start;
  }

  return summarize(durations);
}

function runWarehouseOpBenchmark() {
  const warehouse = createInitialWarehouse();
  const additions = RESOURCE_IDS.map((resourceId) => ({ resourceId, amount: 1 }));

  for (let i = 0; i < WARMUP_ITERATIONS; i += 1) {
    addResources(warehouse, additions);
  }

  const durations = new Array(TIMED_ITERATIONS);

  for (let i = 0; i < TIMED_ITERATIONS; i += 1) {
    const start = performance.now();
    const added = addResources(warehouse, additions);
    removeResources(added.ok ? added.warehouse : warehouse, additions);
    durations[i] = performance.now() - start;
  }

  return summarize(durations);
}

function formatMs(value) {
  return `${value.toFixed(4)} ms`;
}

function benchmarkTier(label, targetProductionBuildingCount) {
  const { gameData, syntheticIds, allProductionIds } = buildScenario(targetProductionBuildingCount);
  const buildingTypeCount = BUILDING_IDS.length;

  const ownedCounts = {};
  for (const id of BUILDING_IDS) {
    ownedCounts[id] = gameData.ownedBuildings[id]?.ownedCount ?? 0;
  }

  const tick = runTickBenchmark(gameData);
  const workforce = runWorkforceBenchmark(ownedCounts);

  removeSyntheticBuildings(syntheticIds);

  console.log(`\n=== ${label} ===`);
  console.log(
    `building types: ${buildingTypeCount} (production: ${allProductionIds.length}, housing: 2)`,
  );
  console.log(
    `advanceAllBuildings  avg ${formatMs(tick.avg)}  median ${formatMs(tick.median)}  p95 ${formatMs(tick.p95)}  max ${formatMs(tick.max)}`,
  );
  console.log(
    `allocateWorkforce    avg ${formatMs(workforce.avg)}  median ${formatMs(workforce.median)}  p95 ${formatMs(workforce.p95)}  max ${formatMs(workforce.max)}`,
  );
  console.log(`  workforce share of tick: ${((workforce.avg / tick.avg) * 100).toFixed(1)}%`);

  return { label, buildingTypeCount, tick, workforce };
}

console.log('Business Universe — Этап 7 production tick stress benchmark');
console.log(
  `node ${process.version}, ${TIMED_ITERATIONS} timed iterations per tier (+${WARMUP_ITERATIONS} warmup)`,
);

const warehouseOp = runWarehouseOpBenchmark();
console.log(`\n=== warehouse ops (addResources + removeResources, 7 resources) ===`);
console.log(
  `avg ${formatMs(warehouseOp.avg)}  median ${formatMs(warehouseOp.median)}  p95 ${formatMs(warehouseOp.p95)}  max ${formatMs(warehouseOp.max)}`,
);

const results = [
  benchmarkTier('current (7 production buildings)', REAL_PRODUCTION_IDS.length),
  benchmarkTier('25 production buildings', 25),
  benchmarkTier('50 production buildings', 50),
  benchmarkTier('100 production buildings', 100),
];

const budgetMs = SIMULATION_STEP_MS; // 10 Hz step: a tick should stay well under this.
console.log(`\n=== budget check (simulation step = ${budgetMs} ms) ===`);
for (const result of results) {
  const headroom = budgetMs / result.tick.p95;
  console.log(
    `${result.label}: p95 ${formatMs(result.tick.p95)} → ${headroom.toFixed(0)}x headroom under the ${budgetMs} ms step`,
  );
}
