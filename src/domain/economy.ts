import { RESOURCES } from './resources';
import type { BuildingConfig, ResourceAmount, ResourceId, Warehouse } from './types';

export function getSaleIncome(resourceId: ResourceId, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }

  return RESOURCES[resourceId].sellPrice * amount;
}

export type BuildUnitCost = { money: number; resources: readonly ResourceAmount[] };

/**
 * Cost of the next single copy of a building, given how many are already owned.
 * Both the money price and every resource amount grow geometrically with
 * `ownedCount` (`costGrowthRate` per copy) so mass-buying one building forever has
 * diminishing returns instead of staying the best move at every stage of the game
 * — this is the only place that computes a unit cost; everything else sums this
 * over a range of copies.
 */
export function getBuildingUnitCost(config: BuildingConfig, ownedCount: number): BuildUnitCost {
  const scale = config.costGrowthRate ** ownedCount;

  return {
    money: Math.round(config.constructionCost.money * scale),
    resources: config.constructionCost.resources.map((resource) => ({
      resourceId: resource.resourceId,
      amount: Math.round(resource.amount * scale),
    })),
  };
}

/** Merges a resource amount list into a running per-resource total map. */
function addToResourceTotals(
  totals: Map<ResourceId, number>,
  resources: readonly ResourceAmount[],
): void {
  for (const resource of resources) {
    totals.set(resource.resourceId, (totals.get(resource.resourceId) ?? 0) + resource.amount);
  }
}

function resourceTotalsToList(totals: Map<ResourceId, number>): ResourceAmount[] {
  return [...totals.entries()].map(([resourceId, amount]) => ({ resourceId, amount }));
}

export type BuildTotalCost = { money: number; resources: readonly ResourceAmount[] };

export type ConstructionShortfall = {
  missingMoney: number;
  missingResources: readonly ResourceAmount[];
};

/**
 * What is missing to afford the next single copy right now (money and/or any
 * resource), for the "not enough X" hint shown when even one more copy can't be
 * built. Returns `null` once the next copy is fully affordable.
 */
export function getConstructionShortfall(
  money: number,
  warehouse: Warehouse,
  config: BuildingConfig,
  ownedCount: number,
): ConstructionShortfall | null {
  const unit = getBuildingUnitCost(config, ownedCount);
  const missingMoney = Math.max(unit.money - money, 0);
  const missingResources = unit.resources
    .map((resource) => ({
      resourceId: resource.resourceId,
      amount: Math.max(resource.amount - warehouse[resource.resourceId].amount, 0),
    }))
    .filter((resource) => resource.amount > 0);

  if (missingMoney === 0 && missingResources.length === 0) {
    return null;
  }

  return { missingMoney, missingResources };
}

export type BuildQuote = {
  /** Price of the full requested `quantity`, regardless of what's affordable right now. */
  requestedCost: BuildTotalCost;
  /** How many of the requested `quantity` copies the player can actually afford right now. */
  affordableCount: number;
  /** Summed price of exactly `affordableCount` copies. */
  affordableCost: BuildTotalCost;
  /** What's missing for the next copy beyond `affordableCount`, or `null` if none is missing. */
  nextUnitShortfall: ConstructionShortfall | null;
};

/**
 * Single canonical mass-build calculation, used by both the UI (to show price and
 * affordability) and the store (to charge the exact affordable amount) — a single
 * sequential pass over `quantity` computes the nominal price of the whole request
 * and the affordable prefix together, instead of two independent passes over the
 * same range. Per-copy price growth compounds correctly because each copy's cost
 * is computed and rounded individually (see `getBuildingUnitCost`), not derived
 * from a closed-form formula.
 *
 * Money and every required resource are checked together per copy, and — because
 * price only grows with `ownedCount` — once a copy is unaffordable every later one
 * is too, so the affordable prefix stops growing there while the nominal total
 * keeps accumulating for the rest of the request.
 */
export function getBuildQuote(
  money: number,
  warehouse: Warehouse,
  config: BuildingConfig,
  ownedCount: number,
  quantity: number,
): BuildQuote {
  const requestedTotals = new Map<ResourceId, number>();
  const affordableTotals = new Map<ResourceId, number>();

  let requestedMoney = 0;
  let affordableMoney = 0;
  let affordableCount = 0;
  let stillAffordable = Number.isFinite(money);

  for (let i = 0; i < quantity; i += 1) {
    const unit = getBuildingUnitCost(config, ownedCount + i);
    requestedMoney += unit.money;
    addToResourceTotals(requestedTotals, unit.resources);

    if (!stillAffordable) {
      continue;
    }

    const nextMoney = affordableMoney + unit.money;
    const fitsInStock =
      money >= nextMoney &&
      unit.resources.every((resource) => {
        const projected = (affordableTotals.get(resource.resourceId) ?? 0) + resource.amount;
        return projected <= warehouse[resource.resourceId].amount;
      });

    if (!fitsInStock) {
      stillAffordable = false;
      continue;
    }

    affordableMoney = nextMoney;
    addToResourceTotals(affordableTotals, unit.resources);
    affordableCount += 1;
  }

  return {
    requestedCost: { money: requestedMoney, resources: resourceTotalsToList(requestedTotals) },
    affordableCount,
    affordableCost: { money: affordableMoney, resources: resourceTotalsToList(affordableTotals) },
    nextUnitShortfall:
      affordableCount < quantity
        ? getConstructionShortfall(money, warehouse, config, ownedCount + affordableCount)
        : null,
  };
}
