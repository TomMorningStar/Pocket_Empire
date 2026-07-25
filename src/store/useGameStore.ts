import { create } from 'zustand';
import { BUILDINGS } from '../domain/buildings';
import { getBuildQuote, getSaleIncome } from '../domain/economy';
import { createInitialGameData } from '../domain/initialState';
import { advanceAllBuildings } from '../domain/production';
import { clearSave, loadGameData, saveGameData } from '../domain/save';
import type { BuildingId, GameState, OwnedBuilding, ResourceId } from '../domain/types';
import { removeResources } from '../domain/warehouse';
import { useNoticesStore } from './useNoticesStore';

export const useGameStore = create<GameState>()((set, get) => ({
  ...loadGameData(),

  buyBuilding: (buildingId: BuildingId, quantity: number) => {
    const state = get();
    const config = BUILDINGS[buildingId];
    const existing = state.ownedBuildings[buildingId];
    const ownedCount = existing?.ownedCount ?? 0;

    const quote = getBuildQuote(state.money, state.warehouse, config, ownedCount, quantity);

    if (quote.affordableCount <= 0) {
      return;
    }

    // Money and resources are validated together by getBuildQuote; deduct both in
    // one atomic update so a building is never partially paid for.
    let nextWarehouse = state.warehouse;

    if (quote.affordableCost.resources.length > 0) {
      const removalResult = removeResources(state.warehouse, quote.affordableCost.resources);

      if (!removalResult.ok) {
        return;
      }

      nextWarehouse = removalResult.warehouse;
    }

    const nextBuilding: OwnedBuilding = existing
      ? { ...existing, ownedCount: ownedCount + quote.affordableCount }
      : {
          id: buildingId,
          ownedCount: quote.affordableCount,
          progressMs: 0,
          isCycleActive: false,
          status: 'idle',
        };

    set({
      money: state.money - quote.affordableCost.money,
      warehouse: nextWarehouse,
      ownedBuildings: {
        ...state.ownedBuildings,
        [buildingId]: nextBuilding,
      },
    });
    get().saveGame();
    useNoticesStore
      .getState()
      .addNotice({ kind: 'building_built', buildingId, count: quote.affordableCount });
  },

  sellAll: (resourceId: ResourceId) => {
    const state = get();
    const slot = state.warehouse[resourceId];

    if (slot.amount <= 0) {
      return;
    }

    const removalResult = removeResources(state.warehouse, [{ resourceId, amount: slot.amount }]);

    if (!removalResult.ok) {
      return;
    }

    const income = getSaleIncome(resourceId, slot.amount);

    set({
      money: state.money + income,
      warehouse: removalResult.warehouse,
    });
    get().saveGame();
    useNoticesStore
      .getState()
      .addNotice({ kind: 'resources_sold', resourceId, amount: slot.amount, income });
  },

  toggleAutoSell: (resourceId: ResourceId) => {
    const state = get();

    set({
      autoSell: {
        ...state.autoSell,
        [resourceId]: !state.autoSell[resourceId],
      },
    });
    get().saveGame();
  },

  tick: (deltaMs: number) => {
    const state = get();
    const result = advanceAllBuildings(state, deltaMs);

    // Production is a hot path (runs every simulation step). It never writes to
    // storage; persistence is handled by the periodic autosave, `pagehide`, and
    // the discrete user actions below (buy/sell/toggle/reset).
    if (result.gameData !== state) {
      set(result.gameData);
    }
  },

  loadGame: () => {
    set(loadGameData());
  },

  saveGame: () => {
    saveGameData(get());
  },

  resetGame: () => {
    clearSave();
    const freshData = createInitialGameData();
    set(freshData);
    saveGameData(freshData);
    useNoticesStore.setState({ notices: [] });
  },
}));
