import type {
  AllocationMode,
  BagForecastRow,
  BagSkuId,
  BagSkuMeta,
  CapacityAnalysis,
  ClosingStockDayDoc,
  ForecastPriority,
  IngredientId,
  IngredientMeta,
  IngredientRequirementRow,
  InventoryDayDoc,
  MixForecastRow,
  MixId,
  PlanHorizon,
  ProductionDayDoc,
  RecipeDoc,
  ScheduleSlot,
} from '../types';
import {
  BAG_SKU_LIST,
  INGREDIENT_LIST,
  MIX_TO_INVENTORY_ID,
  MIX_TO_INVENTORY_LABEL,
} from './constants';

export const HORIZON_META: Record<
  PlanHorizon,
  { label: string; shortLabel: string; calendarDays: number; weeks: number }
> = {
  '1d': { label: '1 dzień', shortLabel: '1 dz.', calendarDays: 1, weeks: 1 / 7 },
  '1w': { label: '1 tydzień', shortLabel: '1 tydz.', calendarDays: 7, weeks: 1 },
  '2w': { label: '2 tygodnie', shortLabel: '2 tyg.', calendarDays: 14, weeks: 2 },
  '3w': { label: '3 tygodnie', shortLabel: '3 tyg.', calendarDays: 21, weeks: 3 },
  custom: { label: 'Wybrane daty', shortLabel: 'zakres', calendarDays: 7, weeks: 1 },
};

export function getHorizonDaysBetween(
  startDate: string,
  endDate: string
): { calendarDays: number; workingDays: number; weeks: number; label: string } {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) {
    return { calendarDays: 7, workingDays: 5, weeks: 1, label: '7 dni' };
  }
  const s = new Date(sy, sm - 1, sd);
  const e = new Date(ey, em - 1, ed);
  const a = s <= e ? s : e;
  const b = s <= e ? e : s;
  let calendarDays = 0;
  let workingDays = 0;
  const cur = new Date(a);
  while (cur <= b && calendarDays < 366) {
    calendarDays += 1;
    const dow = cur.getDay();
    if (dow !== 0) workingDays += 1; // pon–sob jako dni możliwe do pracy (bez niedziel)
    cur.setDate(cur.getDate() + 1);
  }
  const safeCal = Math.max(1, calendarDays);
  const safeWork = Math.max(1, workingDays);
  return {
    calendarDays: safeCal,
    workingDays: safeWork,
    weeks: safeCal / 7,
    label: `${formatShortDatePl(
      `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, '0')}-${String(
        a.getDate()
      ).padStart(2, '0')}`
    )} – ${formatShortDatePl(
      `${b.getFullYear()}-${String(b.getMonth() + 1).padStart(2, '0')}-${String(
        b.getDate()
      ).padStart(2, '0')}`
    )} (${safeCal} dni / ${safeWork} rob.)`,
  };
}

export function formatKg(val: number): string {
  const safe = Math.round(val);
  return (safe === 0 ? 0 : safe).toLocaleString('pl-PL');
}

export function formatTons(val: number, digits = 1): string {
  const rounded = Number(val.toFixed(digits));
  const safe = rounded === 0 ? 0 : rounded;
  return safe.toLocaleString('pl-PL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function formatDec(val: number, digits = 1): string {
  const rounded = Number(val.toFixed(digits));
  const safe = rounded === 0 ? 0 : rounded;
  return safe.toLocaleString('pl-PL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

export function getUnitLabel(unit: 'kg' | 't'): string {
  return unit === 't' ? 't' : 'kg';
}

export function getUnitPrecision(unit: 'kg' | 't'): number {
  return unit === 't' ? 2 : 0;
}

export function kgToUnit(kg: number, unit: 'kg' | 't'): number {
  if (unit === 't') return Number((kg / 1000).toFixed(3));
  return Math.round(kg);
}

export function unitToKg(val: number, unit: 'kg' | 't'): number {
  if (unit === 't') return Math.round(val * 1000);
  return Math.round(val);
}

export function formatUnitNumber(
  kg: number,
  unit: 'kg' | 't',
  digits?: number
): string {
  if (unit === 't') {
    return formatTons(kg / 1000, digits ?? 2);
  }
  return formatKg(kg);
}

export function formatUnitValue(
  kg: number,
  unit: 'kg' | 't',
  opts?: { signed?: boolean; digits?: number }
): string {
  const numStr = formatUnitNumber(kg, unit, opts?.digits);
  const rounded =
    unit === 't' ? Number((kg / 1000).toFixed(opts?.digits ?? 2)) : Math.round(kg);
  const absStr = numStr.replace(/^-/, '');
  const sign =
    rounded < 0 ? '−' : opts?.signed && rounded > 0 ? '+' : '';
  return `${sign}${absStr} ${unit}`;
}

export function formatAltWeight(
  kg: number,
  unit: 'kg' | 't',
  extra?: string
): string {
  const alt =
    unit === 't' ? `${formatKg(kg)} kg` : `${formatTons(kg / 1000, 2)} t`;
  return extra ? `${alt} · ${extra}` : alt;
}

export function getIsoWeekId(date: Date): string {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getNextWeekId(referenceDate?: Date): string {
  const base = referenceDate ? new Date(referenceDate) : new Date();
  base.setDate(base.getDate() + 7);
  return getIsoWeekId(base);
}

export function getDaysInMonth(monthKey: string): string[] {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return [];
  const total = new Date(year, month, 0).getDate();
  const res: string[] = [];
  for (let d = 1; d <= total; d++) {
    res.push(`${yStr}-${mStr}-${String(d).padStart(2, '0')}`);
  }
  return res;
}

export function formatShortDatePl(dateId: string): string {
  const parts = dateId.split('-');
  if (parts.length !== 3) return dateId;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function isSundayDate(dateId: string): boolean {
  const [y, m, d] = dateId.split('-').map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getDay() === 0;
}

export function isSaturdayDate(dateId: string): boolean {
  const [y, m, d] = dateId.split('-').map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getDay() === 6;
}

export function getDayWeekdayShortPl(dateId: string): string {
  const [y, m, d] = dateId.split('-').map(Number);
  if (!y || !m || !d) return '';
  const names = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb'];
  return names[new Date(y, m - 1, d).getDay()];
}

export function computeRecipeWeight(
  recipe: RecipeDoc,
  ingredients: IngredientMeta[] = INGREDIENT_LIST
): number {
  const keys = new Set<string>([
    ...ingredients.map((i) => i.id),
    ...Object.keys(recipe.ingredients || {}),
  ]);
  let sum = 0;
  for (const k of keys) {
    sum += Number(recipe.ingredients?.[k]) || 0;
  }
  return sum;
}

export function getRecipeMap(recipes: RecipeDoc[]): Record<MixId, RecipeDoc> {
  const map: Record<MixId, RecipeDoc> = {};
  for (const r of recipes) {
    map[r.mixId] = r;
  }
  return map;
}

export function getMixInventoryId(mixId: MixId): string {
  return (MIX_TO_INVENTORY_ID as Record<string, string>)[mixId] || mixId.toLowerCase();
}

export function getMixInventoryLabel(mixId: MixId): string {
  return (MIX_TO_INVENTORY_LABEL as Record<string, string>)[mixId] || mixId;
}

export interface Table3Row {
  ingredientId: IngredientId;
  label: string;
  fromBaxKg: number;
  fromBagsDirectKg: number;
  fromBagsMixKg: number;
  totalKg: number;
}

/**
 * Tabela 3: zużycie składników (dynamiczne receptury, składniki i worki).
 */
export function computeTable3Consumption(
  monthDays: ProductionDayDoc[],
  recipes: RecipeDoc[],
  includeBags: boolean,
  ingredients: IngredientMeta[] = INGREDIENT_LIST,
  bagSkus: BagSkuMeta[] = BAG_SKU_LIST
): Table3Row[] {
  const recipeMap = getRecipeMap(recipes);
  const fromBax: Record<IngredientId, number> = Object.fromEntries(
    ingredients.map((i) => [i.id, 0])
  );
  const fromBagsDirect: Record<IngredientId, number> = { ...fromBax };
  const fromBagsMix: Record<IngredientId, number> = { ...fromBax };

  for (const day of monthDays) {
    for (const r of recipes) {
      const baxCount = Number(day.baxProduction?.[r.mixId]) || 0;
      if (baxCount <= 0) continue;
      for (const ing of ingredients) {
        fromBax[ing.id] =
          (fromBax[ing.id] || 0) +
          baxCount * (Number(r.ingredients?.[ing.id]) || 0);
      }
    }

    if (includeBags) {
      for (const sku of bagSkus) {
        const kg = Number(day.bagProductionKg?.[sku.id]) || 0;
        if (kg <= 0) continue;
        if (sku.kind === 'ingredient' && sku.ingredientId) {
          fromBagsDirect[sku.ingredientId] =
            (fromBagsDirect[sku.ingredientId] || 0) + kg;
        } else if (sku.kind === 'mix' && sku.mixId) {
          const recipe = recipeMap[sku.mixId];
          if (!recipe) continue;
          const weight =
            computeRecipeWeight(recipe, ingredients) || recipe.baxWeightKg || 1300;
          const ratio = kg / weight;
          for (const ing of ingredients) {
            fromBagsMix[ing.id] =
              (fromBagsMix[ing.id] || 0) +
              ratio * (Number(recipe.ingredients?.[ing.id]) || 0);
          }
        }
      }
    }
  }

  return ingredients.map((ing) => {
    const b = Math.round(fromBax[ing.id] || 0);
    const bd = Math.round(fromBagsDirect[ing.id] || 0);
    const bm = Math.round(fromBagsMix[ing.id] || 0);
    return {
      ingredientId: ing.id,
      label: ing.label,
      fromBaxKg: b,
      fromBagsDirectKg: bd,
      fromBagsMixKg: bm,
      totalKg: b + bd + bm,
    };
  });
}

export function getLatestInventoryDay(
  inventoryDays: InventoryDayDoc[]
): InventoryDayDoc | null {
  if (!inventoryDays.length) return null;
  const sorted = [...inventoryDays].sort((a, b) =>
    b.dateId.localeCompare(a.dateId)
  );
  return sorted[0];
}

export function getLatestClosingStockDay(
  closingDays: ClosingStockDayDoc[]
): ClosingStockDayDoc | null {
  if (!closingDays.length) return null;
  const sorted = [...closingDays].sort((a, b) =>
    b.dateId.localeCompare(a.dateId)
  );
  return sorted[0];
}

export function getInventoryItemTotalKg(
  entry: { paletyKg: number; baxyKg: number; baxySzt: number } | undefined,
  baxWeightKg = 1300
): number {
  if (!entry) return 0;
  const palety = Number(entry.paletyKg) || 0;
  const baxyKg = Number(entry.baxyKg) || 0;
  const baxySzt = Number(entry.baxySzt) || 0;
  if (baxyKg > 0) return palety + baxyKg;
  return palety + baxySzt * baxWeightKg;
}

export function getInventoryItemBax(
  entry: { paletyKg: number; baxyKg: number; baxySzt: number } | undefined,
  baxWeightKg: number
): number {
  if (!entry) return 0;
  const baxySzt = Number(entry.baxySzt) || 0;
  const baxyKg = Number(entry.baxyKg) || 0;
  const paletyKg = Number(entry.paletyKg) || 0;
  if (baxySzt > 0 || baxyKg > 0) {
    const baseBax = baxySzt > 0 ? baxySzt : baxyKg / (baxWeightKg || 1300);
    return baseBax + paletyKg / (baxWeightKg || 1300);
  }
  return paletyKg / (baxWeightKg || 1300);
}

/**
 * Analiza realnej dziennej wydajności produkcji na podstawie dni roboczych z historią > 0.
 */
export function analyzeProductionCapacity(
  productionDays: ProductionDayDoc[],
  recipes: RecipeDoc[],
  includeBagMixes: boolean,
  bagSkus: BagSkuMeta[] = BAG_SKU_LIST
): CapacityAnalysis {
  const recipeMap = getRecipeMap(recipes);
  let activeDaysCount = 0;
  let totalKg = 0;
  let totalBax = 0;
  let maxDayKg = 0;
  let maxDayBax = 0;
  let maxDailyDateId: string | null = null;

  for (const day of productionDays) {
    let dayKg = 0;
    let dayBax = 0;
    for (const r of recipes) {
      const bax = Number(day.baxProduction?.[r.mixId]) || 0;
      if (bax > 0) {
        const w = r.baxWeightKg || 1300;
        dayBax += bax;
        dayKg += bax * w;
      }
    }
    if (includeBagMixes) {
      for (const sku of bagSkus) {
        if (sku.kind !== 'mix' || !sku.mixId) continue;
        const kg = Number(day.bagProductionKg?.[sku.id]) || 0;
        if (kg > 0) {
          const w = recipeMap[sku.mixId]?.baxWeightKg || 1300;
          dayKg += kg;
          dayBax += kg / w;
        }
      }
    }
    if (dayKg > 0) {
      activeDaysCount += 1;
      totalKg += dayKg;
      totalBax += dayBax;
      if (dayKg > maxDayKg) {
        maxDayKg = dayKg;
        maxDayBax = dayBax;
        maxDailyDateId = day.dateId;
      }
    }
  }

  const avgDailyTons =
    activeDaysCount > 0 ? totalKg / 1000 / activeDaysCount : 0;
  const avgDailyBax = activeDaysCount > 0 ? totalBax / activeDaysCount : 0;
  const maxDailyTons = maxDayKg / 1000;
  const realisticDailyLimitTons =
    activeDaysCount > 0
      ? Math.max(1, Math.round(avgDailyTons * 1.25 * 2) / 2)
      : 8;

  return {
    activeDaysCount,
    totalProducedTons: totalKg / 1000,
    avgDailyTons,
    avgDailyBax,
    maxDailyTons,
    maxDailyBax: maxDayBax,
    maxDailyDateId,
    realisticDailyLimitTons,
  };
}

export interface ForecastComputeOptions {
  windowWeeks: number;
  bufferPercent: number;
  includeBagMixes: boolean;
  includeKjInInventory: boolean;
  horizon?: PlanHorizon;
  customStartDate?: string;
  customEndDate?: string;
  dailyCapacityTons?: number;
  workingDaysPerWeek?: number;
  targetTonsBudget?: number | null;
  allocationMode?: AllocationMode;
  ingredients?: IngredientMeta[];
  bagSkus?: BagSkuMeta[];
  bagMinStockKg?: Record<BagSkuId, number>;
  bagStockKg?: Record<BagSkuId, number>;
  manualOverrides: Partial<Record<MixId, number>>;
  overrideNotes: Partial<Record<MixId, string>>;
}

export interface WeeklyTrendPoint {
  weekId: string;
  label: string;
  totalBax: number;
  totalTons: number;
  [key: string]: string | number;
}

export function buildWeeklyTrend(
  productionDays: ProductionDayDoc[],
  recipes: RecipeDoc[],
  includeBagMixes: boolean,
  bagSkus: BagSkuMeta[] = BAG_SKU_LIST
): WeeklyTrendPoint[] {
  const recipeMap = getRecipeMap(recipes);
  const buckets = new Map<string, WeeklyTrendPoint>();

  for (const day of productionDays) {
    const [y, m, d] = day.dateId.split('-').map(Number);
    if (!y || !m || !d) continue;
    const weekId = getIsoWeekId(new Date(y, m - 1, d));
    let pt = buckets.get(weekId);
    if (!pt) {
      pt = {
        weekId,
        label: weekId.replace(/^\d{4}-/, ''),
        totalBax: 0,
        totalTons: 0,
      };
      for (const r of recipes) pt[r.mixId] = 0;
      buckets.set(weekId, pt);
    }

    for (const r of recipes) {
      const bax = Number(day.baxProduction?.[r.mixId]) || 0;
      const w = r.baxWeightKg || 1300;
      pt[r.mixId] = Number(pt[r.mixId] || 0) + bax;
      pt.totalBax += bax;
      pt.totalTons += (bax * w) / 1000;
    }

    if (includeBagMixes) {
      for (const sku of bagSkus) {
        if (sku.kind !== 'mix' || !sku.mixId) continue;
        const kg = Number(day.bagProductionKg?.[sku.id]) || 0;
        if (kg <= 0) continue;
        const weight = recipeMap[sku.mixId]?.baxWeightKg || 1300;
        const eq = kg / weight;
        pt[sku.mixId] = Number(pt[sku.mixId] || 0) + eq;
        pt.totalBax += eq;
        pt.totalTons += kg / 1000;
      }
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.weekId.localeCompare(b.weekId))
    .map((p) => {
      const next: WeeklyTrendPoint = {
        ...p,
        totalBax: Number(p.totalBax.toFixed(1)),
        totalTons: Number(p.totalTons.toFixed(1)),
      };
      for (const r of recipes) {
        next[r.mixId] = Number(Number(p[r.mixId] || 0).toFixed(1));
      }
      return next;
    });
}

export function buildProductionSchedule(
  mixRows: MixForecastRow[],
  dailyCapacityTons: number,
  horizon: PlanHorizon,
  horizonWorkingDays: number,
  workingDaysPerWeek = 5
): ScheduleSlot[] {
  const cap = Math.max(0.5, dailyCapacityTons);
  const itemsQueue = [...mixRows]
    .filter((r) => r.finalPlannedTons > 0.01)
    .sort((a, b) => a.queueOrder - b.queueOrder)
    .map((r) => ({
      mixId: r.mixId,
      remainingTons: r.finalPlannedTons,
      baxWeightTons: (r.baxWeightKg || 1300) / 1000,
      isUrgent: r.priority === 'Pilne',
    }));

  if (itemsQueue.length === 0) return [];

  const isMultiWeek =
    horizon === '2w' || horizon === '3w' || horizonWorkingDays > 7;
  const slotCapacity = isMultiWeek ? cap * workingDaysPerWeek : cap;
  const maxSlots = isMultiWeek
    ? Math.max(1, Math.ceil(horizonWorkingDays / workingDaysPerWeek))
    : Math.max(1, horizonWorkingDays);

  const slots: ScheduleSlot[] = [];

  for (let s = 1; s <= maxSlots; s++) {
    const slot: ScheduleSlot = {
      slotLabel: isMultiWeek ? `Tydzień ${s}` : `Dzień ${s}`,
      capacityTons: Number(slotCapacity.toFixed(1)),
      usedTons: 0,
      items: [],
    };
    let remSlot = slotCapacity;

    for (const q of itemsQueue) {
      if (q.remainingTons <= 0.01 || remSlot <= 0.01) continue;
      const take = Math.min(q.remainingTons, remSlot);
      if (take > 0.01) {
        slot.items.push({
          mixId: q.mixId,
          tons: Number(take.toFixed(1)),
          baxes: Number((take / q.baxWeightTons).toFixed(1)),
          isUrgent: q.isUrgent,
        });
        q.remainingTons -= take;
        remSlot -= take;
        slot.usedTons += take;
      }
    }
    slot.usedTons = Number(slot.usedTons.toFixed(1));
    if (slot.items.length > 0) slots.push(slot);
  }

  const leftoverItems = itemsQueue.filter((q) => q.remainingTons > 0.05);
  if (leftoverItems.length > 0) {
    slots.push({
      slotLabel: 'Poza limitem (kolejny cykl)',
      capacityTons: Number(slotCapacity.toFixed(1)),
      usedTons: Number(
        leftoverItems.reduce((s, q) => s + q.remainingTons, 0).toFixed(1)
      ),
      items: leftoverItems.map((q) => ({
        mixId: q.mixId,
        tons: Number(q.remainingTons.toFixed(1)),
        baxes: Number((q.remainingTons / q.baxWeightTons).toFixed(1)),
        isUrgent: q.isUrgent,
      })),
    });
  }

  return slots;
}

/**
 * Główny dwufazowy algorytm prognozowania i alokacji z limitem mocy produkcyjnej
 * + prognoza dla worków 25/30/20 kg.
 */
export function computeWeeklyForecast(
  productionDays: ProductionDayDoc[],
  recipes: RecipeDoc[],
  latestInventory: InventoryDayDoc | null,
  options: ForecastComputeOptions
): {
  mixRows: MixForecastRow[];
  bagRows: BagForecastRow[];
  ingredientRequirements: IngredientRequirementRow[];
  capacity: CapacityAnalysis;
  schedule: ScheduleSlot[];
  effectiveWeeksCount: number;
  analysisRangeLabel: string;
  horizonLabel: string;
  horizonCalendarDays: number;
  effectiveBudgetTons: number;
  horizonWorkingDays: number;
  maxRealisticBudgetTons: number;
  totalUncappedNeedTons: number;
  isBudgetOverCapacity: boolean;
} {
  const ingredients = options.ingredients || INGREDIENT_LIST;
  const bagSkus = options.bagSkus || BAG_SKU_LIST;
  const recipeMap = getRecipeMap(recipes);

  const horizon: PlanHorizon = options.horizon || '1w';
  const workingDaysPerWeek = Math.max(
    1,
    Math.min(7, options.workingDaysPerWeek ?? 5)
  );

  let horizonWeeks = HORIZON_META[horizon].weeks;
  let horizonCalendarDays = HORIZON_META[horizon].calendarDays;
  let horizonWorkingDays =
    horizon === '1d' ? 1 : horizonWeeks * workingDaysPerWeek;
  let horizonLabel = HORIZON_META[horizon].label;

  if (horizon === 'custom' && options.customStartDate && options.customEndDate) {
    const customInfo = getHorizonDaysBetween(
      options.customStartDate,
      options.customEndDate
    );
    horizonCalendarDays = customInfo.calendarDays;
    horizonWorkingDays = customInfo.workingDays;
    horizonWeeks = customInfo.weeks;
    horizonLabel = customInfo.label;
  }

  const capacity = analyzeProductionCapacity(
    productionDays,
    recipes,
    options.includeBagMixes,
    bagSkus
  );
  const dailyCapTons = Math.max(
    0.5,
    options.dailyCapacityTons && options.dailyCapacityTons > 0
      ? options.dailyCapacityTons
      : capacity.realisticDailyLimitTons
  );
  const maxRealisticBudgetTons = Number(
    (dailyCapTons * horizonWorkingDays).toFixed(1)
  );
  const effectiveBudgetTons = Number(
    (options.targetTonsBudget !== undefined &&
    options.targetTonsBudget !== null &&
    options.targetTonsBudget >= 0
      ? options.targetTonsBudget
      : maxRealisticBudgetTons
    ).toFixed(1)
  );
  const allocationMode: AllocationMode = options.allocationMode || 'tons';
  const isBudgetOverCapacity =
    capacity.maxDailyTons > 0 &&
    effectiveBudgetTons / horizonWorkingDays > capacity.maxDailyTons * 1.4;

  // Sort production days ascending to isolate latest N weeks window
  const sortedDays = [...productionDays].sort((a, b) =>
    a.dateId.localeCompare(b.dateId)
  );

  let scopedDays = sortedDays;
  let effectiveWeeksCount = 1;
  let analysisRangeLabel = 'Brak danych historycznych';

  if (sortedDays.length > 0) {
    const lastDateStr = sortedDays[sortedDays.length - 1].dateId;
    const [ly, lm, ld] = lastDateStr.split('-').map(Number);
    const lastDate = new Date(ly, lm - 1, ld);

    if (options.windowWeeks > 0) {
      const startDate = new Date(lastDate);
      startDate.setDate(startDate.getDate() - options.windowWeeks * 7 + 1);
      const startStr = `${startDate.getFullYear()}-${String(
        startDate.getMonth() + 1
      ).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`;
      scopedDays = sortedDays.filter((d) => d.dateId >= startStr);
      effectiveWeeksCount = options.windowWeeks;
      analysisRangeLabel = `${formatShortDatePl(startStr)} – ${formatShortDatePl(lastDateStr)} (${options.windowWeeks} tyg.)`;
    } else {
      const firstDateStr = sortedDays[0].dateId;
      const [fy, fm, fd] = firstDateStr.split('-').map(Number);
      const firstDate = new Date(fy, fm - 1, fd);
      const diffDays = Math.max(
        7,
        Math.round((lastDate.getTime() - firstDate.getTime()) / 86400000) + 1
      );
      effectiveWeeksCount = Math.max(1, diffDays / 7);
      analysisRangeLabel = `${formatShortDatePl(firstDateStr)} – ${formatShortDatePl(lastDateStr)} (${effectiveWeeksCount.toFixed(1)} tyg.)`;
    }
  }

  interface WorkRow {
    mixId: MixId;
    inventoryLabel: string;
    baxWeightKg: number;
    baxWeightTons: number;
    avgWeeklyBaxFromTable2: number;
    avgWeeklyBaxFromBags: number;
    avgWeeklyDemandBax: number;
    avgDailyDemandTons: number;
    horizonDemandBax: number;
    horizonDemandTons: number;
    currentStockBax: number;
    currentStockKg: number;
    currentStockTons: number;
    minStockBax: number;
    minStockTons: number;
    deficitToMinTons: number;
    coveragePercent: number;
    targetStockBax: number;
    targetStockTons: number;
    daysOfCoverBefore: number;
    hasInventoryMapping: boolean;
    phase1MinTons: number;
    phase2DemandTons: number;
  }

  const bufferMultiplier = 1 + (options.bufferPercent || 0) / 100;

  const workRows: WorkRow[] = recipes.map((recipe) => {
    const mixId = recipe.mixId;
    const baxWeightKg =
      computeRecipeWeight(recipe, ingredients) || recipe.baxWeightKg || 1300;
    const baxWeightTons = baxWeightKg / 1000;
    const minStockBax = recipe.minStockBax ?? 0;
    const minStockTons = Number((minStockBax * baxWeightTons).toFixed(2));

    let totalBaxTable2 = 0;
    let totalBagMixKg = 0;

    for (const day of scopedDays) {
      totalBaxTable2 += Number(day.baxProduction?.[mixId]) || 0;
      if (options.includeBagMixes) {
        for (const sku of bagSkus) {
          if (sku.kind === 'mix' && sku.mixId === mixId) {
            totalBagMixKg += Number(day.bagProductionKg?.[sku.id]) || 0;
          }
        }
      }
    }

    const avgWeeklyBaxFromTable2 = totalBaxTable2 / effectiveWeeksCount;
    const avgWeeklyBaxFromBags =
      totalBagMixKg / baxWeightKg / effectiveWeeksCount;
    const avgWeeklyDemandBax = avgWeeklyBaxFromTable2 + avgWeeklyBaxFromBags;
    const avgDailyDemandTons = (avgWeeklyDemandBax * baxWeightTons) / 7;

    const horizonDemandBax = avgWeeklyDemandBax * horizonWeeks;
    const horizonDemandTons = horizonDemandBax * baxWeightTons;

    const invId = getMixInventoryId(mixId);
    const hasInventoryMapping =
      mixId !== 'KJ' || options.includeKjInInventory;
    const invEntry = hasInventoryMapping
      ? latestInventory?.items?.[invId]
      : undefined;
    const currentStockBax = hasInventoryMapping
      ? getInventoryItemBax(invEntry, baxWeightKg)
      : 0;
    const currentStockKg = hasInventoryMapping
      ? getInventoryItemTotalKg(invEntry, baxWeightKg)
      : 0;
    const currentStockTons = currentStockKg / 1000;

    const deficitToMinTons = hasInventoryMapping
      ? Math.max(0, minStockTons - currentStockTons)
      : 0;
    const coveragePercent =
      minStockTons > 0.01
        ? (currentStockTons / minStockTons) * 100
        : currentStockTons > 0
        ? 100
        : 0;

    const targetStockTons =
      horizonDemandTons * bufferMultiplier + minStockTons;
    const targetStockBax = targetStockTons / baxWeightTons;

    const daysOfCoverBefore =
      avgDailyDemandTons > 0.005
        ? currentStockTons / avgDailyDemandTons
        : 99;

    return {
      mixId,
      inventoryLabel: getMixInventoryLabel(mixId),
      baxWeightKg,
      baxWeightTons,
      avgWeeklyBaxFromTable2,
      avgWeeklyBaxFromBags,
      avgWeeklyDemandBax,
      avgDailyDemandTons,
      horizonDemandBax,
      horizonDemandTons,
      currentStockBax,
      currentStockKg,
      currentStockTons,
      minStockBax,
      minStockTons,
      deficitToMinTons,
      coveragePercent,
      targetStockBax,
      targetStockTons,
      daysOfCoverBefore,
      hasInventoryMapping,
      phase1MinTons: 0,
      phase2DemandTons: 0,
    };
  });

  const totalUncappedNeedTons = Number(
    workRows
      .reduce(
        (sum, r) => sum + Math.max(0, r.targetStockTons - r.currentStockTons),
        0
      )
      .toFixed(1)
  );

  // Two-phase priority allocation within effectiveBudgetTons
  let remainingTons = effectiveBudgetTons;

  const belowMinRows = workRows
    .filter((r) => r.hasInventoryMapping && r.deficitToMinTons > 0.01)
    .sort((a, b) => {
      if (Math.abs(a.coveragePercent - b.coveragePercent) > 0.5) {
        return a.coveragePercent - b.coveragePercent;
      }
      return b.deficitToMinTons - a.deficitToMinTons;
    });

  for (const r of belowMinRows) {
    if (remainingTons <= 0.01) break;
    if (allocationMode === 'bax') {
      const neededBax = Math.ceil(r.deficitToMinTons / r.baxWeightTons);
      const affordableBax = Math.floor(remainingTons / r.baxWeightTons);
      const allocBax = Math.min(neededBax, affordableBax);
      if (allocBax > 0) {
        const tons = allocBax * r.baxWeightTons;
        r.phase1MinTons = tons;
        remainingTons -= tons;
      }
    } else {
      const take = Math.min(r.deficitToMinTons, remainingTons);
      r.phase1MinTons = take;
      remainingTons -= take;
    }
  }

  if (remainingTons > 0.01) {
    const needOrder = [...workRows]
      .filter((r) => r.hasInventoryMapping || r.avgWeeklyDemandBax > 0)
      .sort((a, b) => {
        const covA =
          a.avgDailyDemandTons > 0.005
            ? (a.currentStockTons + a.phase1MinTons) / a.avgDailyDemandTons
            : 999;
        const covB =
          b.avgDailyDemandTons > 0.005
            ? (b.currentStockTons + b.phase1MinTons) / b.avgDailyDemandTons
            : 999;
        return covA - covB;
      });

    for (const r of needOrder) {
      if (remainingTons <= 0.01) break;
      const already = r.currentStockTons + r.phase1MinTons;
      const additionalNeed = Math.max(0, r.targetStockTons - already);
      if (additionalNeed <= 0.01) continue;

      if (allocationMode === 'bax') {
        const neededBax = Math.ceil(additionalNeed / r.baxWeightTons);
        const affordableBax = Math.floor(remainingTons / r.baxWeightTons);
        const allocBax = Math.min(neededBax, affordableBax);
        if (allocBax > 0) {
          const tons = allocBax * r.baxWeightTons;
          r.phase2DemandTons = tons;
          remainingTons -= tons;
        }
      } else {
        const take = Math.min(additionalNeed, remainingTons);
        r.phase2DemandTons = take;
        remainingTons -= take;
      }
    }
  }

  if (remainingTons > 0.05) {
    const activeMixes = workRows.filter((r) => r.avgDailyDemandTons > 0.005);
    const totalDemand = activeMixes.reduce(
      (s, r) => s + r.avgDailyDemandTons,
      0
    );
    if (totalDemand > 0) {
      if (allocationMode === 'bax') {
        while (true) {
          const candidates = activeMixes
            .filter((r) => r.baxWeightTons <= remainingTons + 0.001)
            .sort((a, b) => {
              const covA =
                (a.currentStockTons + a.phase1MinTons + a.phase2DemandTons) /
                a.avgDailyDemandTons;
              const covB =
                (b.currentStockTons + b.phase1MinTons + b.phase2DemandTons) /
                b.avgDailyDemandTons;
              return covA - covB;
            });
          if (candidates.length === 0) break;
          candidates[0].phase2DemandTons += candidates[0].baxWeightTons;
          remainingTons -= candidates[0].baxWeightTons;
        }
      } else {
        const pool = remainingTons;
        for (const r of activeMixes) {
          const share = (r.avgDailyDemandTons / totalDemand) * pool;
          r.phase2DemandTons += share;
          remainingTons -= share;
        }
      }
    }
  }

  const rankedIds = [...workRows]
    .sort((a, b) => {
      const aBelow = a.hasInventoryMapping && a.deficitToMinTons > 0.01 ? 0 : 1;
      const bBelow = b.hasInventoryMapping && b.deficitToMinTons > 0.01 ? 0 : 1;
      if (aBelow !== bBelow) return aBelow - bBelow;
      if (aBelow === 0) return a.coveragePercent - b.coveragePercent;
      const aPlanned = a.phase1MinTons + a.phase2DemandTons;
      const bPlanned = b.phase1MinTons + b.phase2DemandTons;
      if (aPlanned > 0 && bPlanned === 0) return -1;
      if (bPlanned > 0 && aPlanned === 0) return 1;
      return a.daysOfCoverBefore - b.daysOfCoverBefore;
    })
    .map((r) => r.mixId);

  const mixRows: MixForecastRow[] = workRows.map((r) => {
    const queueOrder = rankedIds.indexOf(r.mixId) + 1;
    const systemRecommendedTons = Number(
      (r.phase1MinTons + r.phase2DemandTons).toFixed(2)
    );
    const systemRecommendedBax = Number(
      (systemRecommendedTons / r.baxWeightTons).toFixed(
        allocationMode === 'bax' ? 0 : 1
      )
    );

    const overrideVal = options.manualOverrides[r.mixId];
    const manualOverrideBax =
      typeof overrideVal === 'number' && !Number.isNaN(overrideVal)
        ? Math.max(0, Number(overrideVal))
        : null;

    const finalPlannedBax =
      manualOverrideBax !== null ? manualOverrideBax : systemRecommendedBax;
    const finalPlannedKg = Math.round(finalPlannedBax * r.baxWeightKg);
    const finalPlannedTons = Number((finalPlannedKg / 1000).toFixed(2));
    const stockAfterPlanTons = Number(
      (r.currentStockTons + finalPlannedTons).toFixed(2)
    );
    const daysOfCoverAfter =
      r.avgDailyDemandTons > 0.005
        ? stockAfterPlanTons / r.avgDailyDemandTons
        : 99;

    let priority: ForecastPriority = 'Zapas OK';
    let reason = 'Aktualny zapas pokrywa minimum i popyt w tym horyzoncie.';

    if (sortedDays.length === 0) {
      priority = 'Zapas OK';
      reason = 'Brak danych produkcyjnych w wybranym okresie.';
    } else if (r.hasInventoryMapping && r.deficitToMinTons > 0.01) {
      priority = 'Pilne';
      reason = `Faza 1: poniżej min. ${formatTons(r.minStockTons)} t (brak ${formatTons(
        r.deficitToMinTons
      )} t). Przydzielono ${formatTons(r.phase1MinTons)} t do min.${
        r.phase2DemandTons > 0.05
          ? ` + ${formatTons(r.phase2DemandTons)} t na zapas.`
          : '.'
      }`;
    } else if (!r.hasInventoryMapping) {
      priority = systemRecommendedTons > 0.05 ? 'Uzupełnij' : 'Zapas OK';
      reason = `Poza Tabelą 5 (KJ ukryte) · zużycie ${formatTons(
        r.horizonDemandTons
      )} t.`;
    } else if (systemRecommendedTons > 0.05) {
      priority = 'Uzupełnij';
      reason = `Faza 2: pokrycie ${Math.round(
        r.daysOfCoverBefore
      )} dni → zaplanowano ${formatTons(systemRecommendedTons)} t z puli.`;
    }

    if (manualOverrideBax !== null) {
      reason = `Korekta ręczna planisty (system sugerował ${formatTons(
        systemRecommendedTons
      )} t).`;
    }

    return {
      mixId: r.mixId,
      inventoryLabel: r.inventoryLabel,
      baxWeightKg: r.baxWeightKg,
      avgDailyDemandTons: r.avgDailyDemandTons,
      avgWeeklyBaxFromTable2: r.avgWeeklyBaxFromTable2,
      avgWeeklyBaxFromBags: r.avgWeeklyBaxFromBags,
      avgWeeklyDemandBax: r.avgWeeklyDemandBax,
      horizonDemandBax: r.horizonDemandBax,
      horizonDemandTons: r.horizonDemandTons,
      currentStockBax: r.currentStockBax,
      currentStockKg: r.currentStockKg,
      currentStockTons: r.currentStockTons,
      minStockBax: r.minStockBax,
      minStockTons: r.minStockTons,
      deficitToMinTons: r.deficitToMinTons,
      coveragePercent: r.coveragePercent,
      targetStockBax: r.targetStockBax,
      phase1MinTons: Number(r.phase1MinTons.toFixed(2)),
      phase2DemandTons: Number(r.phase2DemandTons.toFixed(2)),
      systemRecommendedTons,
      systemRecommendedBax,
      manualOverrideBax,
      finalPlannedBax,
      finalPlannedKg,
      finalPlannedTons,
      stockAfterPlanTons,
      daysOfCoverBefore: r.daysOfCoverBefore,
      daysOfCoverAfter,
      queueOrder,
      priority,
      reason,
      overrideNote: options.overrideNotes[r.mixId] || '',
      hasInventoryMapping: r.hasInventoryMapping,
    };
  });

  const sortedMixRows = [...mixRows].sort((a, b) => a.queueOrder - b.queueOrder);

  // Separate forecast rows for bags (worki 25/30/20 kg)
  const bagRows: BagForecastRow[] = bagSkus.map((sku) => {
    let totalKg = 0;
    for (const day of scopedDays) {
      totalKg += Number(day.bagProductionKg?.[sku.id]) || 0;
    }
    const avgDailyKg = totalKg / Math.max(1, effectiveWeeksCount * 7);
    const horizonDemandKg = Math.round(avgDailyKg * horizonCalendarDays);
    const currentStockKg = Number(options.bagStockKg?.[sku.id] ?? 0);
    const minStockKg = Number(options.bagMinStockKg?.[sku.id] ?? 0);
    const deficitToMinKg = Math.max(0, minStockKg - currentStockKg);
    const targetKg = Math.max(
      minStockKg,
      Math.round(horizonDemandKg * bufferMultiplier + minStockKg)
    );
    const recommendedKg = Math.max(0, Math.round(targetKg - currentStockKg));
    const recommendedBags = Math.ceil(recommendedKg / (sku.bagWeightKg || 25));

    let priority: ForecastPriority = 'Zapas OK';
    if (deficitToMinKg > 0) priority = 'Pilne';
    else if (recommendedKg > 0) priority = 'Uzupełnij';

    return {
      skuId: sku.id,
      label: sku.label,
      bagWeightKg: sku.bagWeightKg,
      avgDailyKg,
      horizonDemandKg,
      currentStockKg,
      minStockKg,
      deficitToMinKg,
      recommendedKg,
      recommendedBags,
      priority,
    };
  }).sort((a, b) => {
    const rank = (p: ForecastPriority) =>
      p === 'Pilne' ? 0 : p === 'Uzupełnij' ? 1 : 2;
    if (rank(a.priority) !== rank(b.priority)) {
      return rank(a.priority) - rank(b.priority);
    }
    return b.deficitToMinKg - a.deficitToMinKg;
  });

  const schedule = buildProductionSchedule(
    sortedMixRows,
    dailyCapTons,
    horizon,
    horizonWorkingDays,
    workingDaysPerWeek
  );

  // Raw ingredient requirements for finalPlannedBax
  const requiredByIng: Record<IngredientId, number> = Object.fromEntries(
    ingredients.map((i) => [i.id, 0])
  );

  for (const row of sortedMixRows) {
    const recipe = recipeMap[row.mixId];
    if (!recipe || row.finalPlannedBax <= 0) continue;
    for (const ing of ingredients) {
      requiredByIng[ing.id] =
        (requiredByIng[ing.id] || 0) +
        row.finalPlannedBax * (Number(recipe.ingredients?.[ing.id]) || 0);
    }
  }

  const stockByIng: Partial<Record<IngredientId, number>> = latestInventory
    ? {
        pszenica: getInventoryItemTotalKg(latestInventory.items.pszenica, 1000),
        kukurydza:
          getInventoryItemTotalKg(latestInventory.items.kuk_ziar, 1000) +
          getInventoryItemTotalKg(latestInventory.items.kuk_km, 1000),
        pszenzyto: getInventoryItemTotalKg(
          latestInventory.items.pszenzyto,
          1000
        ),
        jeczmien: getInventoryItemTotalKg(latestInventory.items.jeczmien, 1000),
        rzepak: getInventoryItemTotalKg(latestInventory.items.rzepak, 1000),
        kukurydza_kruszona: getInventoryItemTotalKg(
          latestInventory.items.kuk_kk,
          1000
        ),
      }
    : {};

  const ingredientRequirements: IngredientRequirementRow[] = ingredients
    .map((ing) => {
      const req = Math.round(requiredByIng[ing.id] || 0);
      const tracked = Object.prototype.hasOwnProperty.call(stockByIng, ing.id);
      const stock = tracked ? Math.round(stockByIng[ing.id] ?? 0) : null;
      const delta = stock !== null ? stock - req : null;

      let status: IngredientRequirementRow['status'] = 'Poza ewidencją';
      if (stock !== null) {
        if (stock < req) status = 'Brak';
        else if (req > 0 && stock < req * 1.25) status = 'Niski';
        else status = 'OK';
      }

      return {
        ingredientId: ing.id,
        label: ing.label,
        requiredKg: req,
        currentStockKg: stock,
        deltaKg: delta,
        status,
      };
    })
    .filter((r) => r.requiredKg > 0 || r.currentStockKg !== null);

  return {
    mixRows: sortedMixRows,
    bagRows,
    ingredientRequirements,
    capacity,
    schedule,
    effectiveWeeksCount,
    analysisRangeLabel,
    horizonLabel,
    horizonCalendarDays,
    effectiveBudgetTons,
    horizonWorkingDays,
    maxRealisticBudgetTons,
    totalUncappedNeedTons,
    isBudgetOverCapacity,
  };
}
