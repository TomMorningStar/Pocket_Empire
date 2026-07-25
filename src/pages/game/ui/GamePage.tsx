import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Background } from '../../../widgets/background';
import { BuildingsPanel } from '../../../widgets/buildings-panel';
import { Header } from '../../../widgets/header';
import { LanguagePanel } from '../../../widgets/language-panel';
import { PopulationSummary } from '../../../widgets/population-summary';
import { ProductionNotice } from '../../../widgets/production-notice';
import { SettingsPanel } from '../../../widgets/settings-panel';
import { Sidebar, type AppTab } from '../../../widgets/sidebar';
import { WarehousePanel } from '../../../widgets/warehouse-panel';
import './GamePage.css';

/** Sub-view of the settings tab: the menu itself or the language list. */
type SettingsView = 'menu' | 'language';

/**
 * Lazy-mount-once wrapper for one tab's content: renders its children (once
 * mounted by the parent on first visit) and toggles the native `hidden`
 * attribute rather than unmounting, so a revisited tab doesn't recreate its
 * cards/SVG/observers. See `.app__tab-panel` in GamePage.css for the layout
 * side (kept out of the flex flow via `display: contents` while visible).
 */
function TabPanel({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <div className="app__tab-panel" hidden={!active}>
      {children}
    </div>
  );
}

export function GamePage() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<AppTab>('warehouse');
  // Every tab ever visited stays in this set forever, so `TabPanel` keeps its
  // content mounted (just hidden) instead of tearing it down on every switch —
  // only the tab shown on load is mounted up front, everything else waits for
  // its first visit.
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<AppTab>>(
    () => new Set<AppTab>(['warehouse']),
  );
  const [settingsView, setSettingsView] = useState<SettingsView>('menu');
  const [buildQuantity, setBuildQuantity] = useState<number>(1);
  const showBuildQuantityPicker =
    activeTab === 'raw_material' ||
    activeTab === 'construction' ||
    activeTab === 'factory' ||
    activeTab === 'housing';

  const handleTabChange = (tab: AppTab) => {
    // Leaving (or re-entering) settings always lands on the menu, not a stale sub-view.
    setSettingsView('menu');
    setActiveTab(tab);
    setVisitedTabs((prev) => (prev.has(tab) ? prev : new Set(prev).add(tab)));
  };

  const isLanguageOpen = activeTab === 'settings' && settingsView === 'language';
  const title = isLanguageOpen ? t('language.title') : t(`tabs.${activeTab}`);

  return (
    <Background>
      <div className="app">
        <Header
          title={title}
          showBuildQuantityPicker={showBuildQuantityPicker}
          buildQuantity={buildQuantity}
          onBuildQuantityChange={setBuildQuantity}
        />
        <div className="app__body">
          <main className="app__main">
            {visitedTabs.has('warehouse') && (
              <TabPanel active={activeTab === 'warehouse'}>
                <WarehousePanel />
              </TabPanel>
            )}
            {visitedTabs.has('raw_material') && (
              <TabPanel active={activeTab === 'raw_material'}>
                <BuildingsPanel category="raw_material" buildQuantity={buildQuantity} />
              </TabPanel>
            )}
            {visitedTabs.has('construction') && (
              <TabPanel active={activeTab === 'construction'}>
                <BuildingsPanel category="construction" buildQuantity={buildQuantity} />
              </TabPanel>
            )}
            {visitedTabs.has('factory') && (
              <TabPanel active={activeTab === 'factory'}>
                <BuildingsPanel category="factory" buildQuantity={buildQuantity} />
              </TabPanel>
            )}
            {visitedTabs.has('housing') && (
              <TabPanel active={activeTab === 'housing'}>
                <PopulationSummary />
                <BuildingsPanel category="housing" buildQuantity={buildQuantity} />
              </TabPanel>
            )}
            {visitedTabs.has('settings') && (
              <TabPanel active={activeTab === 'settings'}>
                {isLanguageOpen ? (
                  <LanguagePanel onBack={() => setSettingsView('menu')} />
                ) : (
                  <SettingsPanel onOpenLanguage={() => setSettingsView('language')} />
                )}
              </TabPanel>
            )}
          </main>
          <Sidebar activeTab={activeTab} onTabChange={handleTabChange} />
        </div>
        <ProductionNotice />
      </div>
    </Background>
  );
}
