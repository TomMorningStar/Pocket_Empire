import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useShallow } from 'zustand/react/shallow';
import {
  getBuildQuote,
  type BuildTotalCost,
  type ConstructionShortfall,
} from '../../../../domain/economy';
import { getStartBlockReason } from '../../../../domain/production';
import { RESOURCES } from '../../../../domain/resources';
import type {
  BuildingConfig,
  BuildingRunStatus,
  PopulationClassId,
  ProductionBlockReason,
  ResourceAmount,
  ResourceId,
  Warehouse,
} from '../../../../domain/types';
import { ResourceAmountIcons } from '../../../resource';
import { formatMoney, formatNumber, formatPercent } from '../../../../shared/i18n';
import {
  useDeferredIconAnimation,
  useIconAnimationPause,
} from '../../../../shared/lib/iconAnimation';
import { EmojiIcon } from '../../../../shared/ui/EmojiIcon/EmojiIcon';
import { BoxIcon } from '../../../../shared/ui/icons/BoxIcon/BoxIcon';
import {
  selectAutoSellFlags,
  selectBuildingOwnedCount,
  selectBuildingStatus,
  selectMoney,
  selectResourceSlots,
} from '../../../../store/selectors';
import { useGameStore } from '../../../../store/useGameStore';
import './BuildingCard.css';

/** Emoji + localized name, e.g. "🥔 Картошка" — used inside translated templates. */
function describeResource(resourceId: ResourceId, t: TFunction): string {
  return `${RESOURCES[resourceId].emoji} ${t(`resources.${resourceId}.name`)}`;
}

function formatResourceAmount(resourceAmount: ResourceAmount, t: TFunction): string {
  return `${resourceAmount.amount} ${describeResource(resourceAmount.resourceId, t)}`;
}

function formatRecipe(config: BuildingConfig, t: TFunction): string {
  const outputs = config.outputs.map((output) => formatResourceAmount(output, t)).join(', ');

  if (config.inputs.length === 0) {
    return outputs;
  }

  return `${config.inputs.map((input) => formatResourceAmount(input, t)).join(', ')} → ${outputs}`;
}

const POPULATION_CLASS_EMOJI: Record<PopulationClassId, string> = {
  settler: '👤',
  artisan: '👷',
};

function formatBlockReason(reason: ProductionBlockReason, t: TFunction): string {
  const resource = describeResource(reason.resourceId, t);

  if (reason.type === 'missing_input') {
    return t('production.missingResource', {
      resource,
      missing: formatNumber(reason.missingAmount),
    });
  }

  return t('production.outputFull', { resource });
}

/** Money + every required resource, e.g. "500 ₽, 15 🚧 Доски, 10 🪨 Камень". */
function formatConstructionCost(cost: BuildTotalCost, t: TFunction): string {
  const parts = [
    formatMoney(cost.money),
    ...cost.resources.map((resource) => formatResourceAmount(resource, t)),
  ];
  return parts.join(', ');
}

/** Only the parts actually missing right now, in the same "money, resources" order. */
function formatConstructionShortfall(shortfall: ConstructionShortfall, t: TFunction): string {
  const parts: string[] = [];

  if (shortfall.missingMoney > 0) {
    parts.push(formatMoney(shortfall.missingMoney));
  }

  parts.push(...shortfall.missingResources.map((resource) => formatResourceAmount(resource, t)));

  return parts.join(', ');
}

type BuildingCardProps = {
  config: BuildingConfig;
  quantity: number;
};

/**
 * Owns only the parts that change rarely — the (heavy) animated icon, the recipe
 * visual, and the name/count — driven by two primitive subscriptions: `ownedCount`
 * and `status`. Money and warehouse changes are confined to the child components
 * below, so an auto-sell payout or a resource tick never re-renders the icon.
 */
export function BuildingCard({ config, quantity }: BuildingCardProps) {
  const { t } = useTranslation();
  const ownedCount = useGameStore(selectBuildingOwnedCount(config.id));
  const status = useGameStore(selectBuildingStatus(config.id));
  const iconRef = useIconAnimationPause();
  // Render the icon's static pose on first mount so the browser paints a cheap
  // first frame, then switch it on once that frame has actually painted (see
  // `useDeferredIconAnimation`) instead of every card starting its animation
  // (and the `will-change` layer it implies) immediately at mount.
  const animateIcon = useDeferredIconAnimation();

  const isBuilt = ownedCount >= 1;
  const isHousing = config.category === 'housing';
  const cycleSeconds = config.cycleDurationMs / 1000;

  // Housing buildings are skipped by the production tick entirely (see
  // `advanceAllBuildings`), so their `status` never leaves its initial value —
  // showing it would be meaningless ("waiting to start" for a building that
  // never runs a cycle), so all status UI is suppressed for them.
  const isBlocked =
    !isHousing &&
    isBuilt &&
    (status === 'waiting_for_inputs' ||
      status === 'waiting_for_workers' ||
      status === 'output_blocked');
  const statusLabel = !isHousing && isBuilt && status !== null ? t(`buildingStatus.${status}`) : '';

  const categoryModifierClass =
    config.category === 'factory' ? 'building-card--factory' : 'building-card--raw';
  const statusModifierClass =
    !isHousing && isBuilt && status !== null
      ? isBlocked
        ? 'building-card--blocked'
        : `building-card--${status}`
      : '';

  return (
    <li
      className={`building-card glass ${categoryModifierClass} ${statusModifierClass}`.trim()}
      title={statusLabel || undefined}
    >
      <div className="building-card__icon" ref={iconRef}>
        <EmojiIcon emoji={config.emoji} animated={animateIcon} />
      </div>

      <div className="building-card__content">
        <div className="building-card__head">
          <h3 className="building-card__name" title={t(`buildings.${config.id}.description`)}>
            {t(`buildings.${config.id}.name`)}
          </h3>
          {isBuilt && (
            <span className="building-card__count">
              {t('buildingCard.owned', { value: formatNumber(ownedCount) })}
            </span>
          )}
        </div>

        {isHousing ? (
          <p className="building-card__stats">
            {t('buildingCard.housingCapacity', {
              amount: formatNumber(config.housing!.capacity),
              class: t(`population.${config.housing!.populationClassId}.name`),
            })}
          </p>
        ) : (
          <p
            className="building-card__stats"
            aria-label={
              config.workforce
                ? t('buildingCard.recipeAriaWithWorkforce', {
                    recipe: formatRecipe(config, t),
                    seconds: cycleSeconds,
                    workforceCount: config.workforce.required,
                    workforceClass: t(`population.${config.workforce.populationClassId}.name`),
                  })
                : t('buildingCard.recipeAria', {
                    recipe: formatRecipe(config, t),
                    seconds: cycleSeconds,
                  })
            }
          >
            <span className="building-card__stats-visual" aria-hidden="true">
              {config.inputs.length > 0 && (
                <>
                  <ResourceAmountIcons amounts={config.inputs} />
                  <span className="building-card__stats-arrow">→</span>
                </>
              )}
              <ResourceAmountIcons amounts={config.outputs} />
              <span className="building-card__stats-cycle">
                {t('buildingCard.cycleSeconds', { seconds: cycleSeconds })}
              </span>
              {config.workforce && (
                <span className="building-card__stats-workforce">
                  {POPULATION_CLASS_EMOJI[config.workforce.populationClassId]} ×
                  {config.workforce.required}
                </span>
              )}
            </span>
            <StorageIndicator config={config} />
          </p>
        )}

        <div className="building-card__autosell">
          {!isHousing && isBuilt && <AutoSellToggles config={config} />}
          <BuildButton config={config} ownedCount={ownedCount} quantity={quantity} />
        </div>

        {!isHousing &&
          isBuilt &&
          status !== null &&
          (isBlocked ? (
            <BlockReasonText
              config={config}
              ownedCount={ownedCount}
              status={status}
              fallback={statusLabel}
            />
          ) : (
            <span className="visually-hidden">{statusLabel}</span>
          ))}
      </div>
    </li>
  );
}

/**
 * Warehouse fill for this building's output resources: a small warehouse icon
 * plus a progress bar. Subscribes only to the output slots (via `useShallow`),
 * so it refreshes with the relevant stock without touching the heavy card part.
 */
function StorageIndicator({ config }: { config: BuildingConfig }) {
  const { t } = useTranslation();
  const outputIds = useMemo(() => config.outputs.map((output) => output.resourceId), [config]);
  const slots = useGameStore(useShallow(selectResourceSlots(outputIds)));

  const totalAmount = slots.reduce((sum, slot) => sum + slot.amount, 0);
  const totalCapacity = slots.reduce((sum, slot) => sum + slot.capacity, 0);
  const ratio = totalCapacity > 0 ? Math.min(totalAmount / totalCapacity, 1) : 0;

  const label = t('buildingCard.storage', {
    amount: formatNumber(totalAmount),
    capacity: formatNumber(totalCapacity),
  });

  return (
    <span
      className="building-card__storage"
      role="img"
      aria-label={label}
      title={`${label} (${formatPercent(ratio)})`}
    >
      <BoxIcon className="building-card__storage-icon" />
      <span className="building-card__storage-bar">
        <span
          className={
            ratio >= 1
              ? 'building-card__storage-fill building-card__storage-fill--full'
              : 'building-card__storage-fill'
          }
          style={{ width: `${ratio * 100}%` }}
        />
      </span>
    </span>
  );
}

/**
 * Subscribes to money plus only this building's own construction-resource slots
 * (via `useShallow`), so an auto-sell payout or an unrelated resource tick
 * re-renders just this button, not the whole card.
 */
function BuildButton({
  config,
  ownedCount,
  quantity,
}: {
  config: BuildingConfig;
  ownedCount: number;
  quantity: number;
}) {
  const { t } = useTranslation();
  const money = useGameStore(selectMoney);
  const costResourceIds = useMemo(
    () => config.constructionCost.resources.map((resource) => resource.resourceId),
    [config],
  );
  const costResourceSlots = useGameStore(useShallow(selectResourceSlots(costResourceIds)));
  const buyBuilding = useGameStore((state) => state.buyBuilding);

  // `costResourceSlots` keeps its previous reference (via `useShallow`) whenever
  // none of these resources actually changed, so this only rebuilds when the
  // stock behind the price actually moves — not on every unrelated money tick.
  const warehouse = useMemo(() => {
    const nextWarehouse = {} as Warehouse;
    costResourceIds.forEach((resourceId, index) => {
      nextWarehouse[resourceId] = costResourceSlots[index];
    });
    return nextWarehouse;
  }, [costResourceIds, costResourceSlots]);

  // Single canonical pass for both the displayed price and live affordability —
  // see `getBuildQuote`. It still depends on `money`, so this recomputes on every
  // tick money changes, but as one combined pass rather than two independent ones.
  const quote = useMemo(
    () => getBuildQuote(money, warehouse, config, ownedCount, quantity),
    [money, warehouse, config, ownedCount, quantity],
  );
  const canBuild = quote.affordableCount >= 1;
  const cost = useMemo(
    () => formatConstructionCost(quote.requestedCost, t),
    [quote.requestedCost, t],
  );
  // Matches the pre-existing UX: the "missing X" hint only appears when not even
  // one copy is affordable, not for a partial ×N fulfillment.
  const shortfall = canBuild ? null : quote.nextUnitShortfall;

  return (
    <div className="building-card__build-block">
      <button
        type="button"
        className="building-card__build-button glass-btn glass-btn--nested"
        onClick={() => buyBuilding(config.id, quantity)}
        disabled={!canBuild}
        aria-label={t('buildingCard.buildCountAria', {
          count: quantity,
          quantity: formatNumber(quantity),
          cost,
        })}
      >
        {t('buildingCard.build', { cost })}
      </button>
      {shortfall && (
        <p className="building-card__missing-resources">
          {t('buildingCard.missingForBuild', { list: formatConstructionShortfall(shortfall, t) })}
        </p>
      )}
    </div>
  );
}

/** Subscribes only to the auto-sell flags of this building's outputs. */
function AutoSellToggles({ config }: { config: BuildingConfig }) {
  const { t } = useTranslation();
  const outputIds = useMemo(() => config.outputs.map((output) => output.resourceId), [config]);
  const flags = useGameStore(useShallow(selectAutoSellFlags(outputIds)));
  const toggleAutoSell = useGameStore((state) => state.toggleAutoSell);

  return (
    <>
      {config.outputs.map((output, index) => (
        <label key={output.resourceId} className="building-card__autosell-toggle">
          <input
            type="checkbox"
            checked={flags[index]}
            onChange={() => toggleAutoSell(output.resourceId)}
          />
          <span>
            {config.outputs.length > 1
              ? t('buildingCard.autoSellNamed', {
                  resource: t(`resources.${output.resourceId}.name`),
                })
              : t('buildingCard.autoSell')}
          </span>
        </label>
      ))}
    </>
  );
}

/**
 * Renders the precise block reason for screen readers. Subscribes only to the
 * warehouse slots and auto-sell flags of this recipe (via `useShallow`), so its
 * text refreshes when the relevant stock changes without touching the rest of the
 * card. Mounted only while the building is actually blocked.
 */
function BlockReasonText({
  config,
  ownedCount,
  status,
  fallback,
}: {
  config: BuildingConfig;
  ownedCount: number;
  status: BuildingRunStatus;
  fallback: string;
}) {
  const { t } = useTranslation();
  const inputIds = useMemo(() => config.inputs.map((input) => input.resourceId), [config]);
  const outputIds = useMemo(() => config.outputs.map((output) => output.resourceId), [config]);
  const inputSlots = useGameStore(useShallow(selectResourceSlots(inputIds)));
  const outputSlots = useGameStore(useShallow(selectResourceSlots(outputIds)));
  const outputAutoSell = useGameStore(useShallow(selectAutoSellFlags(outputIds)));

  // Reconstruct just the slice of the warehouse/auto-sell this recipe needs so the
  // shared domain query can compute the exact missing amount or overflow. Only
  // rebuilt when the underlying slots/flags actually change (stable references
  // from `useShallow` above), not on every render this component happens to get.
  const warehouse = useMemo(() => {
    const nextWarehouse = {} as Warehouse;
    inputIds.forEach((resourceId, index) => {
      nextWarehouse[resourceId] = inputSlots[index];
    });
    outputIds.forEach((resourceId, index) => {
      nextWarehouse[resourceId] = outputSlots[index];
    });
    return nextWarehouse;
  }, [inputIds, inputSlots, outputIds, outputSlots]);

  const autoSell = useMemo(() => {
    const nextAutoSell = {} as Record<ResourceId, boolean>;
    outputIds.forEach((resourceId, index) => {
      nextAutoSell[resourceId] = outputAutoSell[index];
    });
    return nextAutoSell;
  }, [outputIds, outputAutoSell]);

  // Workforce is checked before inputs/output space in the domain (see
  // `startCycle`), so when that is the actual reason, don't independently ask
  // `getStartBlockReason` — it only knows about inputs/outputs and could report a
  // coincidental, lower-priority shortfall that contradicts the visible status.
  const reason =
    status === 'waiting_for_workers'
      ? null
      : getStartBlockReason({ warehouse, autoSell }, config, ownedCount);
  const text = reason ? formatBlockReason(reason, t) : fallback;

  return <span className="visually-hidden">{text}</span>;
}
