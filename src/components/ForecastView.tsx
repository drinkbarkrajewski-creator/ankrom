import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  RotateCcw,
  Save,
  Unlock,
} from 'lucide-react';
import type {
  AllocationMode,
  BagForecastRow,
  BagSkuId,
  BagSkuMeta,
  CapacityAnalysis,
  DisplayUnit,
  IngredientRequirementRow,
  InventoryDayDoc,
  MixForecastRow,
  MixId,
  PlanHorizon,
  ProductChannel,
  ProductionDayDoc,
  RecipeDoc,
  ScheduleSlot,
  WeeklyForecastDoc,
} from '../types';
import {
  buildWeeklyTrend,
  formatAltWeight,
  formatDec,
  formatShortDatePl,
  formatUnitNumber,
  formatUnitValue,
  getUnitPrecision,
  HORIZON_META,
  kgToUnit,
  unitToKg,
} from '../lib/forecastEngine';
import { NumericStepperInput } from './NumericStepperInput';

interface ForecastViewProps {
  channel: ProductChannel;
  setChannel: (c: ProductChannel) => void;
  displayUnit: DisplayUnit;
  weekId: string;
  setWeekId: (w: string) => void;
  horizon: PlanHorizon;
  setHorizon: (h: PlanHorizon) => void;
  customStartDate: string;
  setCustomStartDate: (d: string) => void;
  customEndDate: string;
  setCustomEndDate: (d: string) => void;
  horizonLabel: string;
  horizonCalendarDays: number;
  dailyCapacityTons: number;
  setDailyCapacityTons: (v: number) => void;
  targetTonsBudget: number | null;
  setTargetTonsBudget: (v: number | null) => void;
  allocationMode: AllocationMode;
  setAllocationMode: (m: AllocationMode) => void;
  forecastDraft: WeeklyForecastDoc;
  onChangeDraft: (next: WeeklyForecastDoc) => void;
  mixRows: MixForecastRow[];
  bagRows: BagForecastRow[];
  ingredientRequirements: IngredientRequirementRow[];
  capacity: CapacityAnalysis;
  schedule: ScheduleSlot[];
  effectiveBudgetTons: number;
  horizonWorkingDays: number;
  maxRealisticBudgetTons: number;
  totalUncappedNeedTons: number;
  isBudgetOverCapacity: boolean;
  analysisRangeLabel: string;
  latestInventory: InventoryDayDoc | null;
  productionDays: ProductionDayDoc[];
  recipes: RecipeDoc[];
  bagSkus: BagSkuMeta[];
  canPlan: boolean;
  isAdmin: boolean;
  saving: boolean;
  isDirty: boolean;
  onSaveForecast: (status: 'draft' | 'approved') => void;
  onExportXlsx: () => void;
  onExportCsv: () => void;
  onLoadSampleData: () => void;
  onGoToExcel: () => void;
  onGoToMinDemand: () => void;
  onQuickUpdateMinTons?: (mixId: MixId, tons: number) => void;
  onQuickUpdateStockTons?: (mixId: MixId, tons: number) => void;
  onQuickUpdateBagMinKg?: (skuId: BagSkuId, kg: number) => void;
  onQuickUpdateBagStockKg?: (skuId: BagSkuId, kg: number) => void;
}

const HORIZON_OPTIONS: PlanHorizon[] = ['1d', '1w', '2w', '3w', 'custom'];

const CHART_COLORS = [
  '#15803d',
  '#0f766e',
  '#0369a1',
  '#b45309',
  '#475569',
  '#94a3b8',
  '#7c3aed',
  '#be123c',
  '#0d9488',
  '#c2410c',
];

export const ForecastView: React.FC<ForecastViewProps> = ({
  channel,
  setChannel,
  displayUnit,
  weekId,
  setWeekId,
  horizon,
  setHorizon,
  customStartDate,
  setCustomStartDate,
  customEndDate,
  setCustomEndDate,
  horizonLabel,
  horizonCalendarDays,
  dailyCapacityTons,
  setDailyCapacityTons,
  targetTonsBudget,
  setTargetTonsBudget,
  allocationMode,
  setAllocationMode,
  forecastDraft,
  onChangeDraft,
  mixRows,
  bagRows,
  ingredientRequirements,
  capacity,
  schedule,
  effectiveBudgetTons,
  horizonWorkingDays,
  maxRealisticBudgetTons,
  totalUncappedNeedTons,
  isBudgetOverCapacity,
  analysisRangeLabel,
  latestInventory,
  productionDays,
  recipes,
  bagSkus,
  canPlan,
  isAdmin,
  saving,
  isDirty,
  onSaveForecast,
  onExportXlsx,
  onExportCsv,
  onLoadSampleData,
  onGoToExcel,
  onGoToMinDemand,
  onQuickUpdateMinTons,
  onQuickUpdateStockTons,
  onQuickUpdateBagMinKg,
  onQuickUpdateBagStockKg,
}) => {
  const isApproved = forecastDraft.status === 'approved';
  const editable = canPlan && (!isApproved || isAdmin);
  const horizonMeta = HORIZON_META[horizon];
  const shortHorizonTag =
    horizon === 'custom' ? `${horizonCalendarDays}d` : horizonMeta.shortLabel;

  const totals = useMemo(() => {
    const totalBax = mixRows.reduce((s, r) => s + r.finalPlannedBax, 0);
    const totalKg = mixRows.reduce((s, r) => s + r.finalPlannedKg, 0);
    const totalTons = totalKg / 1000;
    const phase1Tons = mixRows.reduce((s, r) => s + r.phase1MinTons, 0);
    const phase2Tons = mixRows.reduce((s, r) => s + r.phase2DemandTons, 0);
    const urgentBaxCount = mixRows.filter((r) => r.priority === 'Pilne').length;
    const urgentBagCount = bagRows.filter((r) => r.priority === 'Pilne').length;
    const bagRecommendedKg = bagRows.reduce((s, r) => s + r.recommendedKg, 0);
    const estDaysAtAvg =
      capacity.avgDailyTons > 0.05 ? totalTons / capacity.avgDailyTons : 0;
    const estDaysAtLimit =
      dailyCapacityTons > 0.05 ? totalTons / dailyCapacityTons : 0;
    return {
      totalBax,
      totalKg,
      totalTons,
      phase1Tons,
      phase2Tons,
      urgentBaxCount,
      urgentBagCount,
      bagRecommendedKg,
      estDaysAtAvg,
      estDaysAtLimit,
    };
  }, [mixRows, bagRows, capacity.avgDailyTons, dailyCapacityTons]);

  const weeklyTrend = useMemo(
    () =>
      buildWeeklyTrend(
        productionDays,
        recipes,
        forecastDraft.includeBagMixes,
        bagSkus
      ),
    [productionDays, recipes, forecastDraft.includeBagMixes, bagSkus]
  );

  const handleOverrideChange = (mixId: MixId, raw: string) => {
    if (!editable) return;
    const nextOverrides = { ...forecastDraft.manualOverrides };
    const cleaned = raw.replace(',', '.').trim();
    if (cleaned === '') {
      delete nextOverrides[mixId];
    } else {
      const parsed = Number(cleaned);
      if (Number.isFinite(parsed) && parsed >= 0) {
        nextOverrides[mixId] = Number(parsed.toFixed(1));
      }
    }
    onChangeDraft({ ...forecastDraft, manualOverrides: nextOverrides });
  };

  const handleNoteChange = (mixId: MixId, note: string) => {
    if (!editable) return;
    onChangeDraft({
      ...forecastDraft,
      overrideNotes: {
        ...forecastDraft.overrideNotes,
        [mixId]: note.slice(0, 120),
      },
    });
  };

  const handleResetOverrides = () => {
    if (!editable) return;
    onChangeDraft({
      ...forecastDraft,
      manualOverrides: {},
      overrideNotes: {},
    });
  };

  const shiftWeek = (delta: number) => {
    const m = weekId.match(/^(\d{4})-W(\d{2})$/);
    if (!m) return;
    let y = Number(m[1]);
    let w = Number(m[2]) + delta;
    if (w < 1) {
      y -= 1;
      w = 52;
    } else if (w > 52) {
      y += 1;
      w = 1;
    }
    setWeekId(`${y}-W${String(w).padStart(2, '0')}`);
  };

  if (productionDays.length === 0) {
    return (
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Prognoza produkcji ({weekId})
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Brak zapisanej historii produkcji (Tabele 2 i 4). Aby obliczyć
            realistyczny plan i kolejkę priorytetów, zaimportuj plik Excel lub
            załaduj dane referencyjne z maja 2026.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-8 flex flex-col items-start gap-4 max-w-2xl">
          <h2 className="text-base font-semibold text-slate-900">
            Rozpocznij pracę z danymi
          </h2>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onLoadSampleData}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              Załaduj dane przykładowe (maj 2026)
            </button>
            <button
              type="button"
              onClick={onGoToExcel}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Importuj plik Excel (.xlsx)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Plan produkcji: {horizonLabel}
            </h1>
            <div className="inline-flex items-center border border-slate-300 rounded-md bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => shiftWeek(-1)}
                className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 border-r border-slate-200 cursor-pointer"
                aria-label="Poprzedni tydzień"
              >
                Poprzedni
              </button>
              <span className="px-2 py-1 text-xs font-mono text-slate-700 border-r border-slate-200">
                {weekId}
              </span>
              <button
                type="button"
                onClick={() => shiftWeek(1)}
                className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                aria-label="Następny tydzień"
              >
                Następny
              </button>
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            <span>Analiza: {analysisRangeLabel}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              Magazyn:{' '}
              {latestInventory
                ? formatShortDatePl(latestInventory.dateId)
                : 'brak wpisu'}
            </span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              Śr. wydajność:{' '}
              {formatUnitValue(capacity.avgDailyTons * 1000, displayUnit)}/dzień
              rob. (maks.{' '}
              {formatUnitValue(capacity.maxDailyTons * 1000, displayUnit)})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={onExportXlsx}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Excel (.xlsx)
          </button>
          {canPlan && (
            <>
              {isApproved && isAdmin ? (
                <button
                  type="button"
                  onClick={() => onSaveForecast('draft')}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Odblokuj do edycji
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onSaveForecast('draft')}
                    disabled={saving || !editable}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {isDirty ? 'Zapisz szkic' : 'Zapisano'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveForecast('approved')}
                    disabled={saving || !editable}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Zatwierdź plan
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Channel Split + Planner Simulator Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Channel segmented toggle */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'Wszystko' },
                { id: 'bax', label: 'Baxy' },
                { id: 'bags', label: 'Worki 25 kg' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChannel(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  channel === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Horizon segmented control */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600">
              Horyzont:
            </span>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {HORIZON_OPTIONS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    setHorizon(h);
                    setTargetTonsBudget(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    horizon === h
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {HORIZON_META[h].label}
                </button>
              ))}
            </div>
          </div>

          {/* Allocation mode */}
          {channel !== 'bags' && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setAllocationMode('tons')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  allocationMode === 'tons'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                W tonach
              </button>
              <button
                type="button"
                onClick={() => setAllocationMode('bax')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  allocationMode === 'bax'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pełne baxy
              </button>
            </div>
          )}
        </div>

        {/* Custom Date Range Pickers */}
        {horizon === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
            <span className="font-medium text-slate-700">
              Wybierz zakres zapasu:
            </span>
            <label className="inline-flex items-center gap-2">
              <span className="text-slate-500">Od</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => {
                  if (e.target.value) setCustomStartDate(e.target.value);
                }}
                className="px-2.5 py-1 font-mono bg-slate-50 border border-slate-300 rounded-md"
              />
            </label>
            <label className="inline-flex items-center gap-2">
              <span className="text-slate-500">Do</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => {
                  if (e.target.value) setCustomEndDate(e.target.value);
                }}
                className="px-2.5 py-1 font-mono bg-slate-50 border border-slate-300 rounded-md"
              />
            </label>
            <span className="font-mono text-emerald-800 font-medium">
              {horizonCalendarDays} dni kalendarzowych / {horizonWorkingDays}{' '}
              roboczych
            </span>
          </div>
        )}

        {/* Budget & daily capacity inputs with NumericStepperInput */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200 items-end">
          <div className="block">
            <span className="text-xs font-medium text-slate-700 block">
              Ile chcesz wyprodukować? [{displayUnit}] ({shortHorizonTag})
            </span>
            <div className="mt-1 flex items-center gap-2 flex-wrap">
              <NumericStepperInput
                value={kgToUnit(
                  (targetTonsBudget !== null
                    ? targetTonsBudget
                    : maxRealisticBudgetTons) * 1000,
                  displayUnit
                )}
                step={displayUnit === 't' ? 0.5 : 500}
                min={0}
                precision={getUnitPrecision(displayUnit)}
                ariaLabel={`Ile chcesz wyprodukować (${displayUnit})`}
                className="border-emerald-600"
                inputClassName="w-24 font-semibold text-sm"
                onChange={(val) =>
                  setTargetTonsBudget(unitToKg(val, displayUnit) / 1000)
                }
              />
              <span className="text-xs text-slate-500">{displayUnit}</span>
              {targetTonsBudget !== null && (
                <button
                  type="button"
                  onClick={() => setTargetTonsBudget(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                >
                  auto (
                  {formatUnitValue(maxRealisticBudgetTons * 1000, displayUnit)})
                </button>
              )}
            </div>
            <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5">
              {formatAltWeight(
                (targetTonsBudget !== null
                  ? targetTonsBudget
                  : maxRealisticBudgetTons) * 1000,
                displayUnit
              )}
            </div>
          </div>

          <div className="block">
            <span className="text-xs font-medium text-slate-700 block">
              Limit wydajności dziennej [{displayUnit} / dzień rob.]
            </span>
            <div className="mt-1 flex items-center gap-2">
              <NumericStepperInput
                value={kgToUnit(dailyCapacityTons * 1000, displayUnit)}
                step={displayUnit === 't' ? 0.5 : 500}
                min={displayUnit === 't' ? 0.5 : 500}
                precision={getUnitPrecision(displayUnit)}
                ariaLabel={`Limit dzienny (${displayUnit})`}
                inputClassName="w-20 text-sm"
                onChange={(val) =>
                  setDailyCapacityTons(
                    Math.max(0.5, unitToKg(val, displayUnit) / 1000)
                  )
                }
              />
              <span className="text-xs text-slate-500">
                {displayUnit}/dz. ({horizonWorkingDays} dni rob.)
              </span>
            </div>
            <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5">
              {formatAltWeight(dailyCapacityTons * 1000, displayUnit)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pb-1">
            <label className="flex items-center gap-2">
              <span>Okno</span>
              <select
                value={forecastDraft.windowWeeks}
                onChange={(e) =>
                  onChangeDraft({
                    ...forecastDraft,
                    windowWeeks: Number(e.target.value),
                  })
                }
                className="px-2 py-1 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-md"
              >
                <option value={2}>2 tyg.</option>
                <option value={4}>4 tyg.</option>
                <option value={8}>8 tyg.</option>
                <option value={12}>12 tyg.</option>
                <option value={0}>Całość</option>
              </select>
            </label>
            <div className="flex items-center gap-1.5">
              <span>Bufor</span>
              <NumericStepperInput
                value={forecastDraft.bufferPercent}
                step={5}
                min={0}
                precision={0}
                ariaLabel="Bufor procentowy"
                inputClassName="w-12"
                onChange={(val) =>
                  onChangeDraft({ ...forecastDraft, bufferPercent: val })
                }
              />
              <span>%</span>
            </div>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={forecastDraft.includeBagMixes}
                onChange={(e) =>
                  onChangeDraft({
                    ...forecastDraft,
                    includeBagMixes: e.target.checked,
                  })
                }
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
              />
              <span>+ worki T4</span>
            </label>
          </div>
        </div>

        {isBudgetOverCapacity && (
          <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              Wybrana pula (
              {formatUnitValue(effectiveBudgetTons * 1000, displayUnit)} na{' '}
              {horizonWorkingDays} dni rob., tj.{' '}
              {formatUnitValue(
                (effectiveBudgetTons * 1000) / horizonWorkingDays,
                displayUnit
              )}
              /dzień) przekracza historyczne maksimum dnia (
              {formatUnitValue(capacity.maxDailyTons * 1000, displayUnit)}/dzień
              z{' '}
              {capacity.maxDailyDateId
                ? formatShortDatePl(capacity.maxDailyDateId)
                : 'historii'}
              ).
            </span>
          </div>
        )}
      </div>

      {/* Flat KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">
            Rozdzielone Baxy ({shortHorizonTag})
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatUnitNumber(totals.totalKg, displayUnit)}
            </span>
            <span className="text-xs text-slate-500">
              / {formatUnitValue(effectiveBudgetTons * 1000, displayUnit)}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] font-light font-mono tabular-nums text-slate-400">
            {formatAltWeight(
              totals.totalKg,
              displayUnit,
              `${formatDec(totals.totalBax, allocationMode === 'bax' ? 0 : 1)} baxów`
            )}{' '}
            · Faza 1: {formatUnitValue(totals.phase1Tons * 1000, displayUnit)}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Do zrobienia — Worki</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatUnitNumber(totals.bagRecommendedKg, displayUnit)}
            </span>
            <span className="text-xs text-slate-500">{displayUnit}</span>
          </div>
          <div className="mt-0.5 text-[10px] font-light font-mono tabular-nums text-slate-400">
            {formatAltWeight(
              totals.bagRecommendedKg,
              displayUnit,
              `${totals.urgentBagCount} poniżej min.`
            )}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Poniżej minimum (#1)</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                totals.urgentBaxCount + totals.urgentBagCount > 0
                  ? 'text-red-700'
                  : 'text-emerald-700'
              }`}
            >
              {totals.urgentBaxCount + totals.urgentBagCount}
            </span>
            <span className="text-xs text-slate-500">produktów</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            <button
              type="button"
              onClick={onGoToMinDemand}
              className="text-emerald-800 hover:underline cursor-pointer"
            >
              Ustaw minima (Baxy i Worki)
            </button>
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Czas wykonania (Baxy)</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatDec(totals.estDaysAtLimit)}
            </span>
            <span className="text-xs text-slate-500">dni (przy limicie)</span>
          </div>
          <div className="mt-0.5 text-[10px] font-light text-slate-400">
            Śr. tempo: {formatDec(totals.estDaysAtAvg)} dni · pełny popyt:{' '}
            {formatUnitValue(totalUncappedNeedTons * 1000, displayUnit)}
          </div>
        </div>
      </div>

      {/* BAXY Priority Queue Forecast Table */}
      {channel !== 'bags' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Baxy — kolejka priorytetów i plan produkcji ({horizonLabel})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Faza 1 najpierw uzupełnia produkty poniżej minimum. Faza 2
                rozdziela pozostałe tony według popytu i pokrycia dniami.
              </p>
            </div>
            {Object.keys(forecastDraft.manualOverrides).length > 0 &&
              editable && (
                <button
                  type="button"
                  onClick={handleResetOverrides}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Wyczyść korekty
                </button>
              )}
          </div>

          <div className="overflow-x-auto excel-grid-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-2.5 w-10 text-center">#</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Mieszanka</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Stan [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Min. [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Zużycie [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Faza 1 (do min.) [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Faza 2 (zapas) [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Korekta [bax]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Plan [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Priorytet</th>
                  <th className="py-2.5 px-3 min-w-[200px]">Uzasadnienie</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {mixRows.map((row) => {
                  const priorityColor =
                    row.priority === 'Pilne'
                      ? 'text-red-700'
                      : row.priority === 'Uzupełnij'
                      ? 'text-amber-700'
                      : 'text-emerald-700';

                  const stockKg = row.currentStockTons * 1000;
                  const minKg = row.minStockTons * 1000;
                  const deficitKg = row.deficitToMinTons * 1000;
                  const demandKg = row.horizonDemandTons * 1000;
                  const phase1Kg = row.phase1MinTons * 1000;
                  const phase2Kg = row.phase2DemandTons * 1000;
                  const plannedKg = row.finalPlannedKg;

                  return (
                    <tr
                      key={row.mixId}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        row.priority === 'Pilne' ? 'bg-red-50/20' : ''
                      }`}
                    >
                      <td className="py-2.5 px-2.5 text-center font-mono text-xs font-semibold text-slate-500">
                        {row.queueOrder}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {row.mixId}
                        </div>
                        <div className="text-[10px] font-light font-mono text-slate-400">
                          T5: {row.inventoryLabel}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.hasInventoryMapping ? (
                          <div className="inline-flex flex-col items-end gap-0.5">
                            {editable && onQuickUpdateStockTons ? (
                              <NumericStepperInput
                                value={kgToUnit(stockKg, displayUnit)}
                                step={displayUnit === 't' ? 0.5 : 100}
                                precision={getUnitPrecision(displayUnit)}
                                ariaLabel={`Stan (${displayUnit}) ${row.mixId}`}
                                inputClassName="w-20"
                                onChange={(val) =>
                                  onQuickUpdateStockTons(
                                    row.mixId,
                                    unitToKg(val, displayUnit) / 1000
                                  )
                                }
                              />
                            ) : (
                              <div className="text-slate-900">
                                {formatUnitValue(stockKg, displayUnit)}
                              </div>
                            )}
                            <div className="text-[10px] font-light text-slate-400">
                              {formatAltWeight(
                                stockKg,
                                displayUnit,
                                `${formatDec(row.currentStockBax)} bax`
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          {editable && onQuickUpdateMinTons ? (
                            <NumericStepperInput
                              value={kgToUnit(minKg, displayUnit)}
                              step={displayUnit === 't' ? 0.5 : 100}
                              precision={getUnitPrecision(displayUnit)}
                              ariaLabel={`Minimum (${displayUnit}) ${row.mixId}`}
                              inputClassName="w-20"
                              onChange={(val) =>
                                onQuickUpdateMinTons(
                                  row.mixId,
                                  unitToKg(val, displayUnit) / 1000
                                )
                              }
                            />
                          ) : (
                            <span>{formatUnitValue(minKg, displayUnit)}</span>
                          )}
                          <div className="text-[10px] font-light text-slate-400">
                            {formatAltWeight(minKg, displayUnit)}
                          </div>
                          {deficitKg > 10 && row.hasInventoryMapping && (
                            <div className="text-[10px] text-red-700 font-medium">
                              −{formatUnitValue(deficitKg, displayUnit)}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        <div>{formatUnitValue(demandKg, displayUnit)}</div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(
                            demandKg,
                            displayUnit,
                            `${formatDec(row.horizonDemandBax)} bax`
                          )}
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap ${
                          phase1Kg > 0
                            ? 'text-red-700 font-semibold'
                            : 'text-slate-400'
                        }`}
                      >
                        {phase1Kg > 0 ? (
                          <div>
                            <div>
                              {formatUnitValue(phase1Kg, displayUnit, {
                                signed: true,
                              })}
                            </div>
                            <div className="text-[10px] font-light text-slate-400">
                              {formatAltWeight(phase1Kg, displayUnit)}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap ${
                          phase2Kg > 0
                            ? 'text-amber-800 font-medium'
                            : 'text-slate-400'
                        }`}
                      >
                        {phase2Kg > 0 ? (
                          <div>
                            <div>
                              {formatUnitValue(phase2Kg, displayUnit, {
                                signed: true,
                              })}
                            </div>
                            <div className="text-[10px] font-light text-slate-400">
                              {formatAltWeight(phase2Kg, displayUnit)}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="auto"
                          disabled={!editable}
                          value={
                            row.manualOverrideBax !== null
                              ? row.manualOverrideBax
                              : ''
                          }
                          onChange={(e) =>
                            handleOverrideChange(row.mixId, e.target.value)
                          }
                          aria-label={`Korekta ręczna dla ${row.mixId}`}
                          className={`w-16 px-2 py-1 text-right text-xs font-mono tabular-nums border rounded-md transition-colors disabled:opacity-60 ${
                            row.manualOverrideBax !== null
                              ? 'border-emerald-700 bg-emerald-50/40 text-slate-900 font-medium'
                              : 'border-slate-300 bg-white text-slate-800'
                          }`}
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatUnitValue(plannedKg, displayUnit)}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(
                            plannedKg,
                            displayUnit,
                            `${formatDec(
                              row.finalPlannedBax,
                              allocationMode === 'bax' ? 0 : 1
                            )} bax`
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${priorityColor}`}
                        >
                          {row.priority === 'Pilne' ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          ) : row.priority === 'Zapas OK' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : null}
                          {row.priority}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-xs text-slate-600 leading-snug">
                          {row.reason}
                        </div>
                        {editable && (
                          <input
                            type="text"
                            value={row.overrideNote}
                            onChange={(e) =>
                              handleNoteChange(row.mixId, e.target.value)
                            }
                            placeholder="Powód korekty…"
                            className="mt-1 w-full px-2 py-1 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded placeholder:text-slate-400"
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900">
                  <td colSpan={5} className="py-2.5 px-3">
                    Razem rozdzielono ({horizonLabel})
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700 whitespace-nowrap">
                    <div>
                      {formatUnitValue(totals.phase1Tons * 1000, displayUnit, {
                        signed: true,
                      })}
                    </div>
                    <div className="text-[10px] font-light text-slate-400">
                      {formatAltWeight(totals.phase1Tons * 1000, displayUnit)}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                    <div>
                      {formatUnitValue(totals.phase2Tons * 1000, displayUnit, {
                        signed: true,
                      })}
                    </div>
                    <div className="text-[10px] font-light text-slate-400">
                      {formatAltWeight(totals.phase2Tons * 1000, displayUnit)}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-normal text-slate-500">
                    {Object.keys(forecastDraft.manualOverrides).length} korekt
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <div>{formatUnitValue(totals.totalKg, displayUnit)}</div>
                    <div className="text-[10px] font-light text-slate-400">
                      {formatAltWeight(
                        totals.totalKg,
                        displayUnit,
                        `${formatDec(
                          totals.totalBax,
                          allocationMode === 'bax' ? 0 : 1
                        )} bax`
                      )}
                    </div>
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* WORKI 25 kg Priority Forecast Table */}
      {channel !== 'bax' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Worki 25 / 30 / 20 kg — plan i zapotrzebowanie ({horizonLabel})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sugerowana produkcja worków wyliczona z minimalnego stanu,
              historycznego zużycia w wybranym okresie oraz aktualnego stanu
              magazynu.
            </p>
          </div>
          <div className="overflow-x-auto excel-grid-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap">Produkt</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Waga worka
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Stan [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Min. [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Zużycie [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Brak do min. [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Sugestia [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Priorytet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {bagRows.map((row) => {
                  const priorityColor =
                    row.priority === 'Pilne'
                      ? 'text-red-700'
                      : row.priority === 'Uzupełnij'
                      ? 'text-amber-700'
                      : 'text-emerald-700';
                  return (
                    <tr
                      key={row.skuId}
                      className={`hover:bg-slate-50/70 ${
                        row.priority === 'Pilne' ? 'bg-red-50/20' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 font-semibold text-slate-900 text-sm whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {row.bagWeightKg} kg
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          {editable && onQuickUpdateBagStockKg ? (
                            <NumericStepperInput
                              value={kgToUnit(row.currentStockKg, displayUnit)}
                              step={displayUnit === 't' ? 0.05 : row.bagWeightKg}
                              precision={getUnitPrecision(displayUnit)}
                              ariaLabel={`Stan worków (${displayUnit}) ${row.label}`}
                              inputClassName="w-20"
                              onChange={(val) =>
                                onQuickUpdateBagStockKg(
                                  row.skuId,
                                  unitToKg(val, displayUnit)
                                )
                              }
                            />
                          ) : (
                            <span className="font-mono">
                              {formatUnitValue(row.currentStockKg, displayUnit)}
                            </span>
                          )}
                          <span className="text-[10px] font-light font-mono text-slate-400">
                            {formatAltWeight(
                              row.currentStockKg,
                              displayUnit,
                              `${formatDec(
                                row.currentStockKg / (row.bagWeightKg || 25),
                                1
                              )} work.`
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          {editable && onQuickUpdateBagMinKg ? (
                            <NumericStepperInput
                              value={kgToUnit(row.minStockKg, displayUnit)}
                              step={displayUnit === 't' ? 0.05 : row.bagWeightKg}
                              precision={getUnitPrecision(displayUnit)}
                              ariaLabel={`Minimum worków (${displayUnit}) ${row.label}`}
                              inputClassName="w-20"
                              onChange={(val) =>
                                onQuickUpdateBagMinKg(
                                  row.skuId,
                                  unitToKg(val, displayUnit)
                                )
                              }
                            />
                          ) : (
                            <span className="font-mono">
                              {formatUnitValue(row.minStockKg, displayUnit)}
                            </span>
                          )}
                          <span className="text-[10px] font-light font-mono text-slate-400">
                            {formatAltWeight(row.minStockKg, displayUnit)}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        <div>
                          {formatUnitValue(row.horizonDemandKg, displayUnit)}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(row.horizonDemandKg, displayUnit)}
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          row.deficitToMinKg > 0
                            ? 'text-red-700 font-semibold'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.deficitToMinKg > 0 ? (
                          <div>
                            <div>
                              −{formatUnitValue(row.deficitToMinKg, displayUnit)}
                            </div>
                            <div className="text-[10px] font-light text-slate-400">
                              {formatAltWeight(row.deficitToMinKg, displayUnit)}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatUnitValue(row.recommendedKg, displayUnit)}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(
                            row.recommendedKg,
                            displayUnit,
                            `${row.recommendedBags} work.`
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${priorityColor}`}
                        >
                          {row.priority === 'Pilne' ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          ) : row.priority === 'Zapas OK' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : null}
                          {row.priority}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 font-mono tabular-nums">
                  <td colSpan={6} className="py-2.5 px-3 font-sans">
                    Razem sugerowana produkcja worków
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div>
                      {formatUnitValue(totals.bagRecommendedKg, displayUnit)}
                    </div>
                    <div className="text-[10px] font-light text-slate-400">
                      {formatAltWeight(totals.bagRecommendedKg, displayUnit)}
                    </div>
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Realistic Daily / Weekly Schedule (Baxy) */}
      {channel !== 'bags' && schedule.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Sugerowany harmonogram wykonania (limit{' '}
              {formatUnitValue(dailyCapacityTons * 1000, displayUnit)} / dzień
              rob.)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kolejność rozłożona tak, aby nie przeciążać dziennej zmiany
              produkcyjnej.
            </p>
          </div>
          <div className="divide-y divide-slate-200">
            {schedule.map((slot) => (
              <div
                key={slot.slotLabel}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 text-xs"
              >
                <div className="sm:w-44 shrink-0">
                  <div className="font-semibold text-slate-900">
                    {slot.slotLabel}
                  </div>
                  <div className="font-mono tabular-nums text-slate-500">
                    {formatUnitNumber(slot.usedTons * 1000, displayUnit)} /{' '}
                    {formatUnitValue(slot.capacityTons * 1000, displayUnit)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-slate-700">
                  {slot.items.map((it, idx) => (
                    <span
                      key={`${it.mixId}-${idx}`}
                      className="font-mono tabular-nums"
                    >
                      <span
                        className={`font-sans font-semibold ${
                          it.isUrgent ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {it.mixId}
                      </span>{' '}
                      {formatUnitValue(it.tons * 1000, displayUnit)} (
                      {formatDec(it.baxes)} bax)
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom 2-column analytics */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Zapotrzebowanie na surowce pod ten plan ({horizonLabel})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Wyliczone z receptur (Tabela 1) vs stan w Tabeli 5
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2 px-3">Składnik</th>
                  <th className="py-2 px-3 text-right">
                    Wymagane [{displayUnit}]
                  </th>
                  <th className="py-2 px-3 text-right">
                    Magazyn [{displayUnit}]
                  </th>
                  <th className="py-2 px-3 text-right">
                    Bilans [{displayUnit}]
                  </th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {ingredientRequirements.map((ing) => (
                  <tr key={ing.ingredientId} className="hover:bg-slate-50/60">
                    <td className="py-2 px-3 font-medium text-slate-900">
                      {ing.label}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      <div>{formatUnitValue(ing.requiredKg, displayUnit)}</div>
                      <div className="text-[10px] font-light text-slate-400">
                        {formatAltWeight(ing.requiredKg, displayUnit)}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {ing.currentStockKg !== null ? (
                        <div>
                          <div>
                            {formatUnitValue(ing.currentStockKg, displayUnit)}
                          </div>
                          <div className="text-[10px] font-light text-slate-400">
                            {formatAltWeight(ing.currentStockKg, displayUnit)}
                          </div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                        ing.deltaKg === null
                          ? 'text-slate-400'
                          : ing.deltaKg < 0
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {ing.deltaKg !== null ? (
                        <div>
                          <div>
                            {formatUnitValue(ing.deltaKg, displayUnit, {
                              signed: true,
                            })}
                          </div>
                          <div className="text-[10px] font-light text-slate-400">
                            {formatAltWeight(ing.deltaKg, displayUnit)}
                          </div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td
                      className={`py-2 px-3 font-semibold whitespace-nowrap ${
                        ing.status === 'Brak'
                          ? 'text-red-700'
                          : ing.status === 'Niski'
                          ? 'text-amber-700'
                          : ing.status === 'OK'
                          ? 'text-emerald-700'
                          : 'text-slate-400 font-normal'
                      }`}
                    >
                      {ing.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Historia produkcji tygodniowej [baxy]
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {forecastDraft.includeBagMixes
                ? 'Łącznie z przeliczonymi workami mieszankowymi z Tabeli 4'
                : 'Wyłącznie baxy z Tabeli 2'}
            </p>
          </div>
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={weeklyTrend}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#e2e8f0"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {recipes.map((r, idx) => (
                  <Bar
                    key={r.mixId}
                    dataKey={r.mixId}
                    stackId="a"
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
