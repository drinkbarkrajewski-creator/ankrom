import { useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  Check,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Menu,
  Package,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  AllocationMode,
  AppView,
  BagSkuId,
  BagSkuMeta,
  ClosingStockDayDoc,
  DisplayUnit,
  IngredientMeta,
  InventoryDayDoc,
  MixId,
  PlanHorizon,
  ProductChannel,
  ProductionDayDoc,
  RecipeDoc,
  WeeklyForecastDoc,
  WorkspaceSettings,
} from './types';
import { BAG_SKU_LIST, INGREDIENT_LIST } from './lib/constants';
import { loadLocalCache, saveLocalCache } from './lib/dataService';
import {
  exportForecastCsv,
  exportWorkbookXlsx,
  type ParsedExcelImport,
} from './lib/excelAdapter';
import {
  analyzeProductionCapacity,
  computeRecipeWeight,
  computeWeeklyForecast,
  getLatestInventoryDay,
  getMixInventoryId,
  getNextWeekId,
} from './lib/forecastEngine';
import {
  buildMay2026SampleInventory,
  buildMay2026SampleProduction,
  DEFAULT_RECIPES,
  DEFAULT_WORKSPACE_SETTINGS,
} from './lib/sampleData';
import { ClosingStockView } from './components/ClosingStockView';
import { ExcelView } from './components/ExcelView';
import { ForecastView } from './components/ForecastView';
import { InventoryView } from './components/InventoryView';
import { MinDemandView } from './components/MinDemandView';
import { ProductionView } from './components/ProductionView';
import { RecipesView } from './components/RecipesView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: { id: AppView; label: string; icon: typeof CalendarRange }[] = [
  { id: 'forecast', label: 'Plan i priorytety', icon: CalendarRange },
  { id: 'minDemand', label: 'Min. zapotrzebowanie', icon: ShieldAlert },
  { id: 'production', label: 'Produkcja (T2–T4)', icon: ClipboardList },
  { id: 'closingStock', label: 'Stany końcowe', icon: ClipboardCheck },
  { id: 'inventory', label: 'Magazyn (Tabela 5)', icon: Package },
  { id: 'recipes', label: 'Receptury (Tabela 1)', icon: SlidersHorizontal },
  { id: 'excel', label: 'Import / Eksport', icon: FileSpreadsheet },
  { id: 'settings', label: 'Ustawienia', icon: Settings },
];

function makeDefaultBagMinStock(skus: BagSkuMeta[]): Record<BagSkuId, number> {
  return Object.fromEntries(skus.map((s) => [s.id, s.bagWeightKg * 20]));
}

function makeDefaultForecastDraft(
  weekId: string,
  settings: WorkspaceSettings
): WeeklyForecastDoc {
  return {
    weekId,
    windowWeeks: settings.defaultWindowWeeks,
    bufferPercent: settings.defaultBufferPercent,
    includeBagMixes: settings.defaultIncludeBagMixes,
    manualOverrides: {},
    overrideNotes: {},
    status: 'draft',
  };
}

export default function App() {
  const [saving, setSaving] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('forecast');
  const [channel, setChannel] = useState<ProductChannel>('all');
  const [displayUnit, setDisplayUnit] = useState<DisplayUnit>(
    () => loadLocalCache()?.displayUnit || 'kg'
  );

  const [settings, setSettings] = useState<WorkspaceSettings>(
    () => loadLocalCache()?.settings || DEFAULT_WORKSPACE_SETTINGS
  );
  const [ingredients, setIngredients] = useState<IngredientMeta[]>(() => {
    const cached = loadLocalCache()?.ingredients;
    return cached && cached.length > 0 ? cached : INGREDIENT_LIST;
  });
  const [bagSkus, setBagSkus] = useState<BagSkuMeta[]>(() => {
    const cached = loadLocalCache()?.bagSkus;
    return cached && cached.length > 0 ? cached : BAG_SKU_LIST;
  });
  const [recipes, setRecipes] = useState<RecipeDoc[]>(() => {
    const cached = loadLocalCache()?.recipes;
    return cached && cached.length > 0 ? cached : DEFAULT_RECIPES;
  });
  const [productionDays, setProductionDays] = useState<ProductionDayDoc[]>(() => {
    const cached = loadLocalCache()?.productionDays;
    return cached && cached.length > 0 ? cached : buildMay2026SampleProduction();
  });
  const [inventoryDays, setInventoryDays] = useState<InventoryDayDoc[]>(() => {
    const cached = loadLocalCache()?.inventoryDays;
    return cached && cached.length > 0 ? cached : [buildMay2026SampleInventory()];
  });
  const [bagMinStockKg, setBagMinStockKg] = useState<Record<BagSkuId, number>>(
    () =>
      loadLocalCache()?.bagMinStockKg || makeDefaultBagMinStock(BAG_SKU_LIST)
  );
  const [bagStockKg, setBagStockKg] = useState<Record<BagSkuId, number>>(
    () => loadLocalCache()?.bagStockKg || {}
  );
  const [closingStockDays, setClosingStockDays] = useState<ClosingStockDayDoc[]>(
    () => loadLocalCache()?.closingStockDays || []
  );
  const [forecasts, setForecasts] = useState<WeeklyForecastDoc[]>(
    () => loadLocalCache()?.forecasts || []
  );

  const [monthKey, setMonthKey] = useState<string>(() => {
    const cached = loadLocalCache()?.productionDays;
    if (cached && cached.length > 0) {
      return cached[cached.length - 1].monthKey;
    }
    return '2026-05';
  });
  const [horizon, setHorizon] = useState<PlanHorizon>('1w');
  const [customStartDate, setCustomStartDate] = useState<string>('2026-06-01');
  const [customEndDate, setCustomEndDate] = useState<string>('2026-06-14');
  const [allocationMode, setAllocationMode] = useState<AllocationMode>('tons');
  const [dailyCapacityTons, setDailyCapacityTons] = useState<number>(8);
  const [targetTonsBudget, setTargetTonsBudget] = useState<number | null>(null);
  const [weekId, setWeekId] = useState<string>(() =>
    getNextWeekId(new Date('2026-05-31T12:00:00'))
  );
  const [forecastDraft, setForecastDraft] = useState<WeeklyForecastDoc>(() =>
    makeDefaultForecastDraft(
      getNextWeekId(new Date('2026-05-31T12:00:00')),
      DEFAULT_WORKSPACE_SETTINGS
    )
  );
  const [forecastDirty, setForecastDirty] = useState(false);

  const [toast, setToast] = useState<{
    text: string;
    tone: 'ok' | 'error';
  } | null>(null);

  const showToast = (text: string, tone: 'ok' | 'error' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  // Sync local cache automatically in local mode (and persist custom lists/bags/closing stock)
  useEffect(() => {
    saveLocalCache({
      settings,
      recipes,
      productionDays,
      inventoryDays,
      forecasts,
      ingredients,
      bagSkus,
      bagMinStockKg,
      bagStockKg,
      closingStockDays,
      displayUnit,
    });
  }, [
    settings,
    recipes,
    productionDays,
    inventoryDays,
    forecasts,
    ingredients,
    bagSkus,
    bagMinStockKg,
    bagStockKg,
    closingStockDays,
    displayUnit,
  ]);

  // Keep forecast draft synced when weekId or saved forecasts change
  useEffect(() => {
    const saved = forecasts.find((f) => f.weekId === weekId);
    if (saved) {
      setForecastDraft({
        ...saved,
        manualOverrides: { ...saved.manualOverrides },
        overrideNotes: { ...saved.overrideNotes },
      });
    } else {
      setForecastDraft(makeDefaultForecastDraft(weekId, settings));
    }
    setForecastDirty(false);
  }, [
    weekId,
    forecasts,
    settings.defaultWindowWeeks,
    settings.defaultBufferPercent,
    settings.defaultIncludeBagMixes,
  ]);

  const isAdmin = true;
  const canPlan = true;

  const latestInventory = useMemo(
    () => getLatestInventoryDay(inventoryDays),
    [inventoryDays]
  );

  useEffect(() => {
    if (productionDays.length > 0) {
      const cap = analyzeProductionCapacity(
        productionDays,
        recipes,
        forecastDraft.includeBagMixes,
        bagSkus
      );
      setDailyCapacityTons(cap.realisticDailyLimitTons);
    }
  }, [productionDays.length, forecastDraft.includeBagMixes, recipes.length, bagSkus.length]);

  const forecastResult = useMemo(
    () =>
      computeWeeklyForecast(productionDays, recipes, latestInventory, {
        windowWeeks: forecastDraft.windowWeeks,
        bufferPercent: forecastDraft.bufferPercent,
        includeBagMixes: forecastDraft.includeBagMixes,
        includeKjInInventory: settings.includeKjInInventory,
        horizon,
        customStartDate,
        customEndDate,
        dailyCapacityTons,
        workingDaysPerWeek: 5,
        targetTonsBudget,
        allocationMode,
        ingredients,
        bagSkus,
        bagMinStockKg,
        bagStockKg,
        manualOverrides: forecastDraft.manualOverrides,
        overrideNotes: forecastDraft.overrideNotes,
      }),
    [
      productionDays,
      recipes,
      latestInventory,
      forecastDraft,
      settings.includeKjInInventory,
      horizon,
      customStartDate,
      customEndDate,
      dailyCapacityTons,
      targetTonsBudget,
      allocationMode,
      ingredients,
      bagSkus,
      bagMinStockKg,
      bagStockKg,
    ]
  );

  // Action handlers (local persistence via localStorage effect)
  const handleLoadSampleData = async () => {
    setSaving(true);
    try {
      setRecipes(DEFAULT_RECIPES);
      setProductionDays(buildMay2026SampleProduction());
      setInventoryDays([buildMay2026SampleInventory()]);
      setIngredients(INGREDIENT_LIST);
      setBagSkus(BAG_SKU_LIST);
      setBagMinStockKg(makeDefaultBagMinStock(BAG_SKU_LIST));
      setMonthKey('2026-05');
      setWeekId(getNextWeekId(new Date('2026-05-31T12:00:00')));
      showToast('Załadowano dane referencyjne z maja 2026.');
    } catch {
      showToast('Nie udało się załadować danych przykładowych.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRecipes = async (next: RecipeDoc[]) => {
    setSaving(true);
    try {
      setRecipes(next);
      showToast('Zapisano receptury i progi minimalne.');
    } catch {
      showToast('Błąd zapisu receptur.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRecipe = async (
    newRecipe: RecipeDoc,
    createBagSku?: { bagWeightKg: number; label: string }
  ) => {
    const next = [...recipes, newRecipe];
    await handleSaveRecipes(next);
    if (createBagSku) {
      const skuId = `${newRecipe.mixId
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}_${createBagSku.bagWeightKg}`;
      if (!bagSkus.some((s) => s.id === skuId)) {
        const newSku: BagSkuMeta = {
          id: skuId,
          label: createBagSku.label,
          bagWeightKg: createBagSku.bagWeightKg,
          kind: 'mix',
          mixId: newRecipe.mixId,
          isCustom: true,
        };
        setBagSkus((prev) => [...prev, newSku]);
        setBagMinStockKg((prev) => ({
          ...prev,
          [skuId]: createBagSku.bagWeightKg * 20,
        }));
      }
    }
    showToast(`Dodano nowy produkt „${newRecipe.mixId}”.`);
  };

  const handleDeleteRecipe = async (mixId: MixId) => {
    const next = recipes.filter((r) => r.mixId !== mixId);
    setRecipes(next);
    showToast(`Usunięto recepturę „${mixId}”.`);
  };

  const handleAddIngredient = (ing: IngredientMeta) => {
    setIngredients((prev) => [...prev, ing]);
    showToast(`Dodano składnik „${ing.label}”.`);
  };

  const handleAddBagSku = (sku: BagSkuMeta) => {
    setBagSkus((prev) => [...prev, sku]);
    setBagMinStockKg((prev) => ({
      ...prev,
      [sku.id]: sku.bagWeightKg * 20,
    }));
    showToast(`Dodano indeks workowy „${sku.label}”.`);
  };

  const handleSaveClosingDay = async (doc: ClosingStockDayDoc) => {
    setSaving(true);
    try {
      setClosingStockDays((prev) => {
        const map = new Map(prev.map((d) => [d.dateId, d]));
        map.set(doc.dateId, doc);
        return Array.from(map.values()).sort((a, b) =>
          b.dateId.localeCompare(a.dateId)
        );
      });

      // Push closing bag stocks live into bagStockKg
      const nextBagStock: Record<string, number> = { ...bagStockKg };
      for (const [skuId, line] of Object.entries(doc.bagLines)) {
        nextBagStock[skuId] = Math.max(0, Math.round(line.closingKg));
      }
      setBagStockKg(nextBagStock);

      // Mirror closing bax balances into inventoryDays so Plan & Minima update immediately
      const baseInv = latestInventory || buildMay2026SampleInventory();
      const nextItems = { ...baseInv.items };
      for (const [mixId, line] of Object.entries(doc.baxLines)) {
        const r = recipes.find((x) => x.mixId === mixId);
        const wKg = r?.baxWeightKg || 1300;
        const invId = getMixInventoryId(mixId);
        const kg = Math.max(0, Math.round(line.closingKg));
        nextItems[invId] = {
          paletyKg: 0,
          baxyKg: kg,
          baxySzt: Number((kg / wKg).toFixed(1)),
        };
      }
      const updatedInv: InventoryDayDoc = {
        dateId: doc.dateId,
        items: nextItems,
        note: doc.note || 'Aktualizacja z zakładki Stany końcowe',
      };
      setInventoryDays((prev) => {
        const map = new Map(prev.map((d) => [d.dateId, d]));
        map.set(updatedInv.dateId, updatedInv);
        return Array.from(map.values()).sort((a, b) =>
          b.dateId.localeCompare(a.dateId)
        );
      });

      showToast(
        `Zapisano stan końcowy (${doc.dateId}) — zaktualizowano stany bieżące.`
      );
    } catch {
      showToast('Błąd zapisu stanu końcowego.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMonthDays = async (days: ProductionDayDoc[]) => {
    setSaving(true);
    try {
      setProductionDays((prev) => {
        const map = new Map(prev.map((d) => [d.dateId, d]));
        for (const d of days) map.set(d.dateId, d);
        return Array.from(map.values()).sort((a, b) =>
          a.dateId.localeCompare(b.dateId)
        );
      });

      // Automatically synchronize saved closingStockDays for the updated production dates
      const savedByDate = new Map(days.map((d) => [d.dateId, d]));
      const syncedClosingCount = closingStockDays.filter((cd) =>
        savedByDate.has(cd.dateId)
      ).length;
      if (syncedClosingCount > 0) {
        setClosingStockDays((prev) =>
          prev.map((cd) => {
            const pd = savedByDate.get(cd.dateId);
            if (!pd) return cd;

            const nextBaxLines = { ...cd.baxLines };
            for (const r of recipes) {
              const wKg =
                computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300;
              const producedKg = Math.round(
                (Number(pd.baxProduction?.[r.mixId]) || 0) * wKg
              );
              const cur = nextBaxLines[r.mixId] || {
                openingKg: 0,
                producedKg: 0,
                issuedKg: 0,
                closingKg: 0,
              };
              nextBaxLines[r.mixId] = {
                ...cur,
                producedKg,
                closingKg: Math.max(0, cur.openingKg + producedKg - cur.issuedKg),
              };
            }

            const nextBagLines = { ...cd.bagLines };
            for (const sku of bagSkus) {
              const producedKg = Math.round(
                Number(pd.bagProductionKg?.[sku.id]) || 0
              );
              const cur = nextBagLines[sku.id] || {
                openingKg: 0,
                producedKg: 0,
                issuedKg: 0,
                closingKg: 0,
              };
              nextBagLines[sku.id] = {
                ...cur,
                producedKg,
                closingKg: Math.max(0, cur.openingKg + producedKg - cur.issuedKg),
              };
            }

            return {
              ...cd,
              baxLines: nextBaxLines,
              bagLines: nextBagLines,
              savedAt: new Date().toISOString(),
            };
          })
        );
      }

      showToast(
        syncedClosingCount > 0
          ? `Zapisano ${days.length} dni produkcji i zaktualizowano ${syncedClosingCount} dni w Stanach końcowych.`
          : `Zapisano ${days.length} dni produkcji — dostępne automatycznie w Stanach końcowych.`
      );
    } catch {
      showToast('Błąd zapisu danych produkcji.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInventory = async (inv: InventoryDayDoc) => {
    setSaving(true);
    try {
      setInventoryDays((prev) => {
        const map = new Map(prev.map((d) => [d.dateId, d]));
        map.set(inv.dateId, inv);
        return Array.from(map.values()).sort((a, b) =>
          b.dateId.localeCompare(a.dateId)
        );
      });
      showToast('Zapisano stan magazynowy (Tabela 5).');
    } catch {
      showToast('Błąd zapisu stanu magazynowego.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveForecast = async (status: 'draft' | 'approved') => {
    setSaving(true);
    const payload: WeeklyForecastDoc = {
      ...forecastDraft,
      weekId,
      status,
    };
    try {
      setForecasts((prev) => {
        const map = new Map(prev.map((f) => [f.weekId, f]));
        map.set(weekId, payload);
        return Array.from(map.values()).sort((a, b) =>
          b.weekId.localeCompare(a.weekId)
        );
      });
      setForecastDraft(payload);
      setForecastDirty(false);
      showToast(
        status === 'approved'
          ? `Zatwierdzono plan tygodnia ${weekId}.`
          : `Zapisano szkic prognozy ${weekId}.`
      );
    } catch {
      showToast('Błąd zapisu prognozy.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (next: WorkspaceSettings) => {
    setSaving(true);
    try {
      setSettings(next);
      showToast('Zapisano ustawienia zakładu.');
    } catch {
      showToast('Błąd zapisu ustawień.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCommitImport = async (parsed: ParsedExcelImport) => {
    setSaving(true);
    try {
      if (parsed.detectedRecipes.length > 0) {
        setRecipes(parsed.detectedRecipes);
      }
      if (parsed.detectedProductionDays.length > 0) {
        setProductionDays((prev) => {
          const map = new Map(prev.map((d) => [d.dateId, d]));
          for (const d of parsed.detectedProductionDays) map.set(d.dateId, d);
          return Array.from(map.values()).sort((a, b) =>
            a.dateId.localeCompare(b.dateId)
          );
        });
        const latest =
          parsed.detectedProductionDays[
            parsed.detectedProductionDays.length - 1
          ];
        setMonthKey(latest.monthKey);
        setWeekId(getNextWeekId(new Date(`${latest.dateId}T12:00:00`)));
      }
      if (parsed.detectedInventory) {
        setInventoryDays((prev) => {
          const map = new Map(prev.map((d) => [d.dateId, d]));
          map.set(parsed.detectedInventory!.dateId, parsed.detectedInventory!);
          return Array.from(map.values()).sort((a, b) =>
            b.dateId.localeCompare(a.dateId)
          );
        });
      }
      showToast(`Zaimportowano dane z pliku ${parsed.fileName}.`);
      setActiveView('forecast');
    } catch {
      showToast('Błąd zapisu zaimportowanych danych.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportXlsx = () => {
    exportWorkbookXlsx({
      weekId,
      monthKey,
      mixRows: forecastResult.mixRows,
      ingredientRequirements: forecastResult.ingredientRequirements,
      recipes,
      productionDays,
      latestInventory,
      includeKj: settings.includeKjInInventory,
      includeBagsInTable3: forecastDraft.includeBagMixes,
    });
    showToast(`Wyeksportowano skoroszyt PaszPlan_${weekId}.xlsx.`);
  };

  const handleExportCsv = () => {
    exportForecastCsv(weekId, forecastResult.mixRows);
    showToast(`Wyeksportowano raport CSV dla ${weekId}.`);
  };

  const activeNavLabel =
    NAV_ITEMS.find((n) => n.id === activeView)?.label || 'Plan i priorytety';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[248px] bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            PaszPlan
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
            aria-label="Zamknij menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-900">
            Zapis lokalny
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Dane przechowywane w przeglądarce
          </div>
        </div>
      </aside>

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 lg:px-8 bg-white border-b border-slate-200 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Otwórz menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span className="hidden sm:inline">{settings.name}</span>
              <span className="hidden sm:inline mx-2 text-slate-300">/</span>
              <span className="font-medium text-slate-900">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportXlsx}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Eksportuj plan
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">

          {activeView === 'forecast' && (
            <ForecastView
              channel={channel}
              setChannel={setChannel}
              displayUnit={displayUnit}
              weekId={weekId}
              setWeekId={setWeekId}
              horizon={horizon}
              setHorizon={setHorizon}
              customStartDate={customStartDate}
              setCustomStartDate={setCustomStartDate}
              customEndDate={customEndDate}
              setCustomEndDate={setCustomEndDate}
              horizonLabel={forecastResult.horizonLabel}
              horizonCalendarDays={forecastResult.horizonCalendarDays}
              dailyCapacityTons={dailyCapacityTons}
              setDailyCapacityTons={setDailyCapacityTons}
              targetTonsBudget={targetTonsBudget}
              setTargetTonsBudget={setTargetTonsBudget}
              allocationMode={allocationMode}
              setAllocationMode={setAllocationMode}
              forecastDraft={forecastDraft}
              onChangeDraft={(next) => {
                setForecastDraft(next);
                setForecastDirty(true);
              }}
              mixRows={forecastResult.mixRows}
              bagRows={forecastResult.bagRows}
              ingredientRequirements={forecastResult.ingredientRequirements}
              capacity={forecastResult.capacity}
              schedule={forecastResult.schedule}
              effectiveBudgetTons={forecastResult.effectiveBudgetTons}
              horizonWorkingDays={forecastResult.horizonWorkingDays}
              maxRealisticBudgetTons={forecastResult.maxRealisticBudgetTons}
              totalUncappedNeedTons={forecastResult.totalUncappedNeedTons}
              isBudgetOverCapacity={forecastResult.isBudgetOverCapacity}
              analysisRangeLabel={forecastResult.analysisRangeLabel}
              latestInventory={latestInventory}
              productionDays={productionDays}
              recipes={recipes}
              bagSkus={bagSkus}
              canPlan={canPlan}
              isAdmin={isAdmin}
              saving={saving}
              isDirty={forecastDirty}
              onSaveForecast={handleSaveForecast}
              onExportXlsx={handleExportXlsx}
              onExportCsv={handleExportCsv}
              onLoadSampleData={handleLoadSampleData}
              onGoToExcel={() => setActiveView('excel')}
              onGoToMinDemand={() => setActiveView('minDemand')}
              onQuickUpdateMinTons={(mixId, tons) => {
                const next = recipes.map((r) => {
                  if (r.mixId !== mixId) return r;
                  const baxW = (r.baxWeightKg || 1300) / 1000;
                  return {
                    ...r,
                    minStockBax: Math.max(0, Number((tons / baxW).toFixed(2))),
                  };
                });
                setRecipes(next);
              }}
              onQuickUpdateStockTons={(mixId, tons) => {
                const invId = getMixInventoryId(mixId);
                const recipe = recipes.find((r) => r.mixId === mixId);
                const baxWKg = recipe?.baxWeightKg || 1300;
                const kg = Math.max(0, Math.round(tons * 1000));
                const szt = Number((kg / baxWKg).toFixed(1));
                const base = latestInventory || buildMay2026SampleInventory();
                const updated: InventoryDayDoc = {
                  ...base,
                  items: {
                    ...base.items,
                    [invId]: { paletyKg: 0, baxyKg: kg, baxySzt: szt },
                  },
                };
                setInventoryDays((prev) => {
                  const map = new Map(prev.map((d) => [d.dateId, d]));
                  map.set(updated.dateId, updated);
                  return Array.from(map.values()).sort((a, b) =>
                    b.dateId.localeCompare(a.dateId)
                  );
                });
              }}
              onQuickUpdateBagMinKg={(skuId, kg) => {
                setBagMinStockKg((prev) => ({
                  ...prev,
                  [skuId]: Math.max(0, Math.round(kg)),
                }));
              }}
              onQuickUpdateBagStockKg={(skuId, kg) => {
                setBagStockKg((prev) => ({
                  ...prev,
                  [skuId]: Math.max(0, Math.round(kg)),
                }));
              }}
            />
          )}

          {activeView === 'minDemand' && (
            <MinDemandView
              channel={channel}
              setChannel={setChannel}
              displayUnit={displayUnit}
              recipes={recipes}
              ingredients={ingredients}
              bagSkus={bagSkus}
              productionDays={productionDays}
              latestInventory={latestInventory}
              bagMinStockKg={bagMinStockKg}
              bagStockKg={bagStockKg}
              includeKjInInventory={settings.includeKjInInventory}
              includeBagMixes={forecastDraft.includeBagMixes}
              canPlan={canPlan}
              saving={saving}
              onSaveRecipes={handleSaveRecipes}
              onUpdateBagMinStock={setBagMinStockKg}
              onUpdateBagStock={setBagStockKg}
            />
          )}

          {activeView === 'production' && (
            <ProductionView
              channel={channel}
              setChannel={setChannel}
              displayUnit={displayUnit}
              monthKey={monthKey}
              setMonthKey={setMonthKey}
              productionDays={productionDays}
              recipes={recipes}
              ingredients={ingredients}
              bagSkus={bagSkus}
              readOnly={false}
              saving={saving}
              onSaveMonthDays={handleSaveMonthDays}
            />
          )}

          {activeView === 'closingStock' && (
            <ClosingStockView
              channel={channel}
              setChannel={setChannel}
              displayUnit={displayUnit}
              recipes={recipes}
              ingredients={ingredients}
              bagSkus={bagSkus}
              productionDays={productionDays}
              latestInventory={latestInventory}
              bagStockKg={bagStockKg}
              closingStockDays={closingStockDays}
              includeKjInInventory={settings.includeKjInInventory}
              readOnly={false}
              saving={saving}
              onSaveClosingDay={handleSaveClosingDay}
              onGoToProduction={(mk) => {
                setMonthKey(mk);
                setActiveView('production');
              }}
              onFixDayBaxValues={async (dateId, fixMode) => {
                const target = productionDays.find((d) => d.dateId === dateId);
                if (!target) return;
                const nextBax: Record<MixId, number> = {
                  ...target.baxProduction,
                };
                for (const r of recipes) {
                  const rawVal = Number(target.baxProduction?.[r.mixId]) || 0;
                  if (rawVal <= 0) continue;
                  const wKg =
                    computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300;
                  nextBax[r.mixId] =
                    fixMode === 'as_kg'
                      ? Number((rawVal / wKg).toFixed(4))
                      : Number((rawVal / 1000).toFixed(4));
                }
                await handleSaveMonthDays([
                  { ...target, baxProduction: nextBax },
                ]);
                showToast(
                  fixMode === 'as_kg'
                    ? `Przeliczono produkcję z dnia ${dateId} jako kilogramy.`
                    : `Podzielono sztuki baxów z dnia ${dateId} przez 1000.`
                );
              }}
            />
          )}

          {activeView === 'inventory' && (
            <InventoryView
              displayUnit={displayUnit}
              inventoryDays={inventoryDays}
              recipes={recipes}
              includeKjInInventory={settings.includeKjInInventory}
              readOnly={false}
              saving={saving}
              onSaveInventory={handleSaveInventory}
            />
          )}

          {activeView === 'recipes' && (
            <RecipesView
              displayUnit={displayUnit}
              recipes={recipes}
              ingredients={ingredients}
              bagSkus={bagSkus}
              canPlan={canPlan}
              saving={saving}
              onSaveRecipes={handleSaveRecipes}
              onAddRecipe={handleAddRecipe}
              onDeleteRecipe={handleDeleteRecipe}
              onAddIngredient={handleAddIngredient}
              onAddBagSku={handleAddBagSku}
            />
          )}

          {activeView === 'excel' && (
            <ExcelView
              recipes={recipes}
              saving={saving}
              canPlan={canPlan}
              readOnly={false}
              onExportXlsx={handleExportXlsx}
              onExportCsv={handleExportCsv}
              onCommitImport={handleCommitImport}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              displayUnit={displayUnit}
              onChangeDisplayUnit={(u) => {
                setDisplayUnit(u);
                showToast(
                  u === 't'
                    ? 'Zmieniono jednostkę wyświetlania w aplikacji na tony (t).'
                    : 'Zmieniono jednostkę wyświetlania w aplikacji na kilogramy (kg).'
                );
              }}
              saving={saving}
              onSaveSettings={handleSaveSettings}
              onLoadSampleData={handleLoadSampleData}
            />
          )}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-md border shadow-sm transition-opacity ${
            toast.tone === 'error'
              ? 'bg-red-50 text-red-800 border-red-200'
              : 'bg-white text-slate-900 border-slate-300'
          }`}
        >
          {toast.tone === 'ok' && (
            <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
