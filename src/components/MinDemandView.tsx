import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Save } from 'lucide-react';
import type {
  BagSkuId,
  BagSkuMeta,
  DisplayUnit,
  IngredientMeta,
  InventoryDayDoc,
  MixId,
  ProductChannel,
  ProductionDayDoc,
  RecipeDoc,
} from '../types';
import {
  computeRecipeWeight,
  computeTable3Consumption,
  formatAltWeight,
  formatDec,
  formatShortDatePl,
  formatUnitNumber,
  formatUnitValue,
  getInventoryItemTotalKg,
  getMixInventoryId,
  getMixInventoryLabel,
  getUnitPrecision,
  kgToUnit,
  unitToKg,
} from '../lib/forecastEngine';
import { NumericStepperInput } from './NumericStepperInput';

interface MinDemandViewProps {
  channel: ProductChannel;
  setChannel: (c: ProductChannel) => void;
  displayUnit: DisplayUnit;
  recipes: RecipeDoc[];
  ingredients: IngredientMeta[];
  bagSkus: BagSkuMeta[];
  productionDays: ProductionDayDoc[];
  latestInventory: InventoryDayDoc | null;
  bagMinStockKg: Record<BagSkuId, number>;
  bagStockKg: Record<BagSkuId, number>;
  includeKjInInventory: boolean;
  includeBagMixes: boolean;
  canPlan: boolean;
  saving: boolean;
  onSaveRecipes: (next: RecipeDoc[]) => Promise<void>;
  onUpdateBagMinStock: (next: Record<BagSkuId, number>) => void;
  onUpdateBagStock: (next: Record<BagSkuId, number>) => void;
}

export const MinDemandView: React.FC<MinDemandViewProps> = ({
  channel,
  setChannel,
  displayUnit,
  recipes,
  ingredients,
  bagSkus,
  productionDays,
  latestInventory,
  bagMinStockKg,
  bagStockKg,
  includeKjInInventory,
  includeBagMixes,
  canPlan,
  saving,
  onSaveRecipes,
  onUpdateBagMinStock,
  onUpdateBagStock,
}) => {
  const [draft, setDraft] = useState<RecipeDoc[]>(() =>
    recipes.map((r) => ({ ...r, ingredients: { ...r.ingredients } }))
  );
  const [bagMinDraft, setBagMinDraft] = useState<Record<BagSkuId, number>>(() => ({
    ...bagMinStockKg,
  }));
  const [bagStockDraft, setBagStockDraft] = useState<Record<BagSkuId, number>>(
    () => ({ ...bagStockKg })
  );
  const [dirty, setDirty] = useState(false);
  const [targetCoverDays, setTargetCoverDays] = useState<number>(7);

  useEffect(() => {
    setDraft(recipes.map((r) => ({ ...r, ingredients: { ...r.ingredients } })));
    setDirty(false);
  }, [recipes]);

  useEffect(() => {
    setBagMinDraft({ ...bagMinStockKg });
  }, [bagMinStockKg]);

  useEffect(() => {
    setBagStockDraft({ ...bagStockKg });
  }, [bagStockKg]);

  const historyStats = useMemo(() => {
    const sorted = [...productionDays].sort((a, b) =>
      a.dateId.localeCompare(b.dateId)
    );
    const dailyTonsByMix: Record<MixId, number> = {};
    const dailyKgByBag: Record<BagSkuId, number> = {};
    for (const r of recipes) dailyTonsByMix[r.mixId] = 0;
    for (const s of bagSkus) dailyKgByBag[s.id] = 0;

    if (sorted.length === 0) {
      return {
        weeksSpan: 1,
        daysSpan: 7,
        label: 'Brak danych historycznych',
        dailyTonsByMix,
        dailyKgByBag,
        ingTotalsKg: computeTable3Consumption(
          [],
          recipes,
          includeBagMixes,
          ingredients,
          bagSkus
        ),
      };
    }

    const first = sorted[0].dateId;
    const last = sorted[sorted.length - 1].dateId;
    const [fy, fm, fd] = first.split('-').map(Number);
    const [ly, lm, ld] = last.split('-').map(Number);
    const daysSpan = Math.max(
      7,
      Math.round(
        (new Date(ly, lm - 1, ld).getTime() -
          new Date(fy, fm - 1, fd).getTime()) /
          86400000
      ) + 1
    );
    const weeksSpan = daysSpan / 7;

    const totalKgByMix: Record<MixId, number> = {};
    const totalKgByBag: Record<BagSkuId, number> = {};
    for (const r of recipes) totalKgByMix[r.mixId] = 0;
    for (const s of bagSkus) totalKgByBag[s.id] = 0;

    for (const day of sorted) {
      for (const r of recipes) {
        const bax = Number(day.baxProduction?.[r.mixId]) || 0;
        const w = computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300;
        totalKgByMix[r.mixId] = (totalKgByMix[r.mixId] || 0) + bax * w;
      }
      for (const sku of bagSkus) {
        const kg = Number(day.bagProductionKg?.[sku.id]) || 0;
        totalKgByBag[sku.id] = (totalKgByBag[sku.id] || 0) + kg;
        if (includeBagMixes && sku.kind === 'mix' && sku.mixId) {
          totalKgByMix[sku.mixId] = (totalKgByMix[sku.mixId] || 0) + kg;
        }
      }
    }

    for (const r of recipes) {
      dailyTonsByMix[r.mixId] = (totalKgByMix[r.mixId] || 0) / 1000 / daysSpan;
    }
    for (const s of bagSkus) {
      dailyKgByBag[s.id] = (totalKgByBag[s.id] || 0) / daysSpan;
    }

    const ingTotalsKg = computeTable3Consumption(
      sorted,
      recipes,
      includeBagMixes,
      ingredients,
      bagSkus
    );

    return {
      weeksSpan,
      daysSpan,
      label: `${formatShortDatePl(first)} – ${formatShortDatePl(last)} (${daysSpan} dni)`,
      dailyTonsByMix,
      dailyKgByBag,
      ingTotalsKg,
    };
  }, [productionDays, recipes, ingredients, bagSkus, includeBagMixes]);

  const handleMinTonsChange = (mixId: MixId, tons: number) => {
    if (!canPlan) return;
    const safeTons = Math.max(0, tons);
    setDraft((prev) =>
      prev.map((r) => {
        if (r.mixId !== mixId) return r;
        const baxW =
          (computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300) / 1000;
        const bax = Number((safeTons / baxW).toFixed(2));
        return { ...r, minStockBax: bax };
      })
    );
    setDirty(true);
  };

  const handleMinBaxChange = (mixId: MixId, bax: number) => {
    if (!canPlan) return;
    const safeBax = Math.max(0, bax);
    setDraft((prev) =>
      prev.map((r) => (r.mixId === mixId ? { ...r, minStockBax: safeBax } : r))
    );
    setDirty(true);
  };

  const handleBagMinKgChange = (skuId: BagSkuId, kg: number) => {
    if (!canPlan) return;
    const safeKg = Math.max(0, Math.round(kg));
    setBagMinDraft((prev) => ({ ...prev, [skuId]: safeKg }));
    onUpdateBagMinStock({ ...bagMinDraft, [skuId]: safeKg });
  };

  const handleBagStockKgChange = (skuId: BagSkuId, kg: number) => {
    if (!canPlan) return;
    const safeKg = Math.max(0, Math.round(kg));
    setBagStockDraft((prev) => ({ ...prev, [skuId]: safeKg }));
    onUpdateBagStock({ ...bagStockDraft, [skuId]: safeKg });
  };

  const handleAutoComputeFromDays = () => {
    if (!canPlan) return;
    setDraft((prev) =>
      prev.map((r) => {
        const dailyTons = historyStats.dailyTonsByMix[r.mixId] || 0;
        if (dailyTons <= 0.005) return r;
        const baxW =
          (computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300) / 1000;
        const suggestedTons = dailyTons * targetCoverDays;
        const suggestedBax = Math.max(
          0.5,
          Number((suggestedTons / baxW).toFixed(1))
        );
        return { ...r, minStockBax: suggestedBax };
      })
    );
    const nextBagMin: Record<BagSkuId, number> = { ...bagMinDraft };
    for (const sku of bagSkus) {
      const dailyKg = historyStats.dailyKgByBag[sku.id] || 0;
      if (dailyKg <= 0.1) continue;
      const raw = dailyKg * targetCoverDays;
      const w = sku.bagWeightKg || 25;
      nextBagMin[sku.id] = Math.max(w, Math.ceil(raw / w) * w);
    }
    setBagMinDraft(nextBagMin);
    onUpdateBagMinStock(nextBagMin);
    setDirty(true);
  };

  const handleSave = async () => {
    await onSaveRecipes(draft);
    onUpdateBagMinStock(bagMinDraft);
    onUpdateBagStock(bagStockDraft);
    setDirty(false);
  };

  const summary = useMemo(() => {
    let totalMinBaxTons = 0;
    let totalStockBaxTons = 0;
    let belowMinBaxCount = 0;
    for (const r of draft) {
      const baxW =
        (computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300) / 1000;
      const minTons = r.minStockBax * baxW;
      const tracked = r.mixId !== 'KJ' || includeKjInInventory;
      const invId = getMixInventoryId(r.mixId);
      const stockKg = tracked
        ? getInventoryItemTotalKg(latestInventory?.items?.[invId], baxW * 1000)
        : 0;
      const stockTons = stockKg / 1000;
      totalMinBaxTons += minTons;
      if (tracked) {
        totalStockBaxTons += stockTons;
        if (stockTons + 0.01 < minTons) belowMinBaxCount += 1;
      }
    }

    let totalMinBagKg = 0;
    let totalStockBagKg = 0;
    let belowMinBagCount = 0;
    for (const s of bagSkus) {
      const minKg = Number(bagMinDraft[s.id] || 0);
      const stockKg = Number(bagStockDraft[s.id] || 0);
      totalMinBagKg += minKg;
      totalStockBagKg += stockKg;
      if (minKg > 0 && stockKg + 1 < minKg) belowMinBagCount += 1;
    }

    return {
      totalMinBaxTons,
      totalStockBaxTons,
      belowMinBaxCount,
      totalMinBagKg,
      totalStockBagKg,
      belowMinBagCount,
    };
  }, [
    draft,
    ingredients,
    latestInventory,
    includeKjInInventory,
    bagSkus,
    bagMinDraft,
    bagStockDraft,
  ]);

  const rawStockMapKg: Partial<Record<string, number>> = useMemo(() => {
    if (!latestInventory) return {};
    return {
      pszenica: getInventoryItemTotalKg(latestInventory.items.pszenica, 1000),
      kukurydza:
        getInventoryItemTotalKg(latestInventory.items.kuk_ziar, 1000) +
        getInventoryItemTotalKg(latestInventory.items.kuk_km, 1000),
      pszenzyto: getInventoryItemTotalKg(latestInventory.items.pszenzyto, 1000),
      jeczmien: getInventoryItemTotalKg(latestInventory.items.jeczmien, 1000),
      rzepak: getInventoryItemTotalKg(latestInventory.items.rzepak, 1000),
      kukurydza_kruszona: getInventoryItemTotalKg(
        latestInventory.items.kuk_kk,
        1000
      ),
    };
  }, [latestInventory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Minimalne zapotrzebowanie produktów
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            <span>Analiza zużycia: {historyStats.label}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              Zmieniaj wartości strzałkami lub wpisuj ręcznie — bez górnego
              limitu
            </span>
          </p>
        </div>

        {canPlan && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !dirty}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {dirty ? 'Zapisz minima produktów' : 'Zapisano'}
          </button>
        )}
      </div>

      {/* Channel Split Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'all', label: 'Wszystko (Baxy + Worki)' },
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

        {canPlan && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
            <span>Auto-wylicz na:</span>
            <NumericStepperInput
              value={targetCoverDays}
              step={1}
              min={1}
              precision={0}
              ariaLabel="Liczba dni zapasu"
              inputClassName="w-12"
              onChange={setTargetCoverDays}
            />
            <span>dni</span>
            <div className="inline-flex gap-1">
              {[7, 14, 21].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTargetCoverDays(d)}
                  className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                    targetCoverDays === d
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {d / 7} tyg.
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleAutoComputeFromDays}
              disabled={productionDays.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Calculator className="w-3.5 h-3.5" />
              Przelicz minima z historii
            </button>
          </div>
        )}
      </div>

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Minimum — Baxy</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatUnitNumber(summary.totalMinBaxTons * 1000, displayUnit)}
            </span>
            <span className="text-xs text-slate-500">{displayUnit}</span>
          </div>
          <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5">
            {formatAltWeight(summary.totalMinBaxTons * 1000, displayUnit)} · stan:{' '}
            {formatUnitValue(summary.totalStockBaxTons * 1000, displayUnit)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Baxy poniżej minimum</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                summary.belowMinBaxCount > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {summary.belowMinBaxCount}
            </span>
            <span className="text-xs text-slate-500">mieszanek</span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Minimum — Worki</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatUnitNumber(summary.totalMinBagKg, displayUnit)}
            </span>
            <span className="text-xs text-slate-500">{displayUnit}</span>
          </div>
          <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5">
            {formatAltWeight(summary.totalMinBagKg, displayUnit)} · stan:{' '}
            {formatUnitValue(summary.totalStockBagKg, displayUnit)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Worki poniżej minimum</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                summary.belowMinBagCount > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {summary.belowMinBagCount}
            </span>
            <span className="text-xs text-slate-500">indeksów</span>
          </div>
        </div>
      </div>

      {/* BAXY Minimums Table */}
      {channel !== 'bags' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Baxy — progi minimalne mieszanek paszowych
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jeśli produkt spadnie poniżej ustawionego minimum, algorytm w
              pierwszej kolejności uzupełni jego brak z dostępnej puli ton.
            </p>
          </div>
          <div className="overflow-x-auto excel-grid-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap">Mieszanka</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Mapa T5</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Stan [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Zużycie 1 / 2 / 3 tyg. [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Minimum [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Minimum [bax]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Bilans vs min. [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Pokrycie
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {draft.map((r) => {
                  const baxWKg =
                    computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300;
                  const baxWTons = baxWKg / 1000;
                  const tracked = r.mixId !== 'KJ' || includeKjInInventory;
                  const invId = getMixInventoryId(r.mixId);
                  const stockKg = tracked
                    ? getInventoryItemTotalKg(
                        latestInventory?.items?.[invId],
                        baxWKg
                      )
                    : 0;
                  const stockTons = stockKg / 1000;
                  const stockBax = stockKg / baxWKg;

                  const minKg = Math.round(r.minStockBax * baxWKg);
                  const minTons = minKg / 1000;
                  const diffKg = tracked ? stockKg - minKg : 0;
                  const covPct =
                    minTons > 0.01 ? (stockTons / minTons) * 100 : 100;
                  const isBelow = tracked && stockTons + 0.01 < minTons;
                  const dailyKg = (historyStats.dailyTonsByMix[r.mixId] || 0) * 1000;

                  return (
                    <tr
                      key={r.mixId}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isBelow ? 'bg-red-50/30' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {r.mixId}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {getMixInventoryLabel(r.mixId)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {tracked ? (
                          <div>
                            <div className="font-medium text-slate-900">
                              {formatUnitValue(stockKg, displayUnit)}
                            </div>
                            <div className="text-[10px] font-light text-slate-400">
                              {formatAltWeight(
                                stockKg,
                                displayUnit,
                                `${formatDec(stockBax)} bax`
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        <div>
                          {formatUnitNumber(dailyKg * 7, displayUnit)} /{' '}
                          {formatUnitNumber(dailyKg * 14, displayUnit)} /{' '}
                          {formatUnitNumber(dailyKg * 21, displayUnit)}{' '}
                          {displayUnit}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatUnitNumber(
                            dailyKg * 7,
                            displayUnit === 't' ? 'kg' : 't'
                          )}{' '}
                          /{' '}
                          {formatUnitNumber(
                            dailyKg * 14,
                            displayUnit === 't' ? 'kg' : 't'
                          )}{' '}
                          /{' '}
                          {formatUnitNumber(
                            dailyKg * 21,
                            displayUnit === 't' ? 'kg' : 't'
                          )}{' '}
                          {displayUnit === 't' ? 'kg' : 't'}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <NumericStepperInput
                            value={kgToUnit(minKg, displayUnit)}
                            step={displayUnit === 't' ? 0.5 : 100}
                            precision={getUnitPrecision(displayUnit)}
                            disabled={!canPlan}
                            ariaLabel={`Minimum (${displayUnit}) ${r.mixId}`}
                            inputClassName="w-20"
                            onChange={(val) =>
                              handleMinTonsChange(
                                r.mixId,
                                unitToKg(val, displayUnit) / 1000
                              )
                            }
                          />
                          <span className="text-[10px] font-light font-mono text-slate-400">
                            {formatAltWeight(minKg, displayUnit)}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <NumericStepperInput
                            value={r.minStockBax}
                            step={0.5}
                            precision={1}
                            disabled={!canPlan}
                            ariaLabel={`Minimum w baxach ${r.mixId}`}
                            inputClassName="w-16"
                            onChange={(val) => handleMinBaxChange(r.mixId, val)}
                          />
                          <span className="text-[10px] font-light font-mono text-slate-400">
                            1 bax = {formatUnitValue(baxWKg, displayUnit)}
                          </span>
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          !tracked
                            ? 'text-slate-400'
                            : isBelow
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {!tracked ? (
                          '—'
                        ) : (
                          <div>
                            <div>
                              {formatUnitValue(diffKg, displayUnit, {
                                signed: true,
                              })}
                            </div>
                            <div className="text-[10px] font-light text-slate-400">
                              {formatAltWeight(diffKg, displayUnit)}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {!tracked ? '—' : `${Math.round(covPct)}%`}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-xs font-semibold whitespace-nowrap ${
                          !tracked
                            ? 'text-slate-400 font-normal'
                            : isBelow
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {!tracked
                          ? 'Poza T5'
                          : isBelow
                          ? 'Poniżej min.'
                          : 'Zapas OK'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* WORKI 25 kg Minimums Table */}
      {channel !== 'bax' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Worki 25 / 30 / 20 kg — stany minimalne każdego produktu
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ustaw minimalną ilość w kilogramach lub w sztukach worków. Stan
              aktualizuje się automatycznie po zapisaniu zakładki „Stany końcowe”.
            </p>
          </div>
          <div className="overflow-x-auto excel-grid-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap">Produkt</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Stan [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Zużycie 1 / 2 / 3 tyg. [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Minimum [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Minimum [worki]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Brak / nadwyżka [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {bagSkus.map((sku) => {
                  const stockKg = Number(bagStockDraft[sku.id] || 0);
                  const minKg = Number(bagMinDraft[sku.id] || 0);
                  const bagW = sku.bagWeightKg || 25;
                  const stockBags = stockKg / bagW;
                  const minBags = minKg / bagW;
                  const dailyKg = historyStats.dailyKgByBag[sku.id] || 0;
                  const diffKg = stockKg - minKg;
                  const isBelow = minKg > 0 && stockKg + 1 < minKg;

                  return (
                    <tr
                      key={sku.id}
                      className={`hover:bg-slate-50/70 ${
                        isBelow ? 'bg-red-50/30' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 text-sm">
                          {sku.label}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {sku.kind === 'mix'
                            ? `Mieszanka ${sku.mixId}`
                            : 'Surowiec'}{' '}
                          · {sku.bagWeightKg} kg/worek
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <NumericStepperInput
                            value={kgToUnit(stockKg, displayUnit)}
                            step={displayUnit === 't' ? 0.05 : bagW}
                            precision={getUnitPrecision(displayUnit)}
                            disabled={!canPlan}
                            ariaLabel={`Stan worków (${displayUnit}) ${sku.label}`}
                            inputClassName="w-20"
                            onChange={(val) =>
                              handleBagStockKgChange(
                                sku.id,
                                unitToKg(val, displayUnit)
                              )
                            }
                          />
                          <span className="text-[10px] font-light font-mono text-slate-400">
                            {formatAltWeight(
                              stockKg,
                              displayUnit,
                              `${formatDec(stockBags, 1)} work.`
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        <div>
                          {formatUnitNumber(dailyKg * 7, displayUnit)} /{' '}
                          {formatUnitNumber(dailyKg * 14, displayUnit)} /{' '}
                          {formatUnitNumber(dailyKg * 21, displayUnit)}{' '}
                          {displayUnit}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatUnitNumber(
                            dailyKg * 7,
                            displayUnit === 't' ? 'kg' : 't'
                          )}{' '}
                          /{' '}
                          {formatUnitNumber(
                            dailyKg * 14,
                            displayUnit === 't' ? 'kg' : 't'
                          )}{' '}
                          /{' '}
                          {formatUnitNumber(
                            dailyKg * 21,
                            displayUnit === 't' ? 'kg' : 't'
                          )}{' '}
                          {displayUnit === 't' ? 'kg' : 't'}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <NumericStepperInput
                            value={kgToUnit(minKg, displayUnit)}
                            step={displayUnit === 't' ? 0.05 : bagW}
                            precision={getUnitPrecision(displayUnit)}
                            disabled={!canPlan}
                            ariaLabel={`Minimum (${displayUnit}) ${sku.label}`}
                            inputClassName="w-20"
                            onChange={(val) =>
                              handleBagMinKgChange(
                                sku.id,
                                unitToKg(val, displayUnit)
                              )
                            }
                          />
                          <span className="text-[10px] font-light font-mono text-slate-400">
                            {formatAltWeight(minKg, displayUnit)}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <NumericStepperInput
                            value={Number(minBags.toFixed(1))}
                            step={1}
                            precision={1}
                            disabled={!canPlan}
                            ariaLabel={`Minimum w workach ${sku.label}`}
                            inputClassName="w-16"
                            onChange={(bags) =>
                              handleBagMinKgChange(sku.id, bags * bagW)
                            }
                          />
                          <span className="text-[10px] font-light font-mono text-slate-400">
                            {formatUnitValue(minKg, displayUnit)}
                          </span>
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          isBelow ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        <div>
                          {formatUnitValue(diffKg, displayUnit, {
                            signed: true,
                          })}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(diffKg, displayUnit)}
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                          minKg === 0
                            ? 'text-slate-400 font-normal'
                            : isBelow
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {minKg === 0
                          ? 'Brak progu'
                          : isBelow
                          ? 'Poniżej min.'
                          : 'Zapas OK'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Multi-week Raw Material Consumption Analysis */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Analiza zużycia surowców (plan na 1 / 2 / 3 tygodnie)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Średnie zapotrzebowanie na podstawie historii produkcji (
            {historyStats.label}) w zestawieniu z aktualnym stanem magazynu
            (Tabela 5).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-3">Surowiec</th>
                <th className="py-2.5 px-3 text-right">
                  1 dzień [{displayUnit}]
                </th>
                <th className="py-2.5 px-3 text-right">
                  1 tydzień [{displayUnit}]
                </th>
                <th className="py-2.5 px-3 text-right">
                  2 tygodnie [{displayUnit}]
                </th>
                <th className="py-2.5 px-3 text-right">
                  3 tygodnie [{displayUnit}]
                </th>
                <th className="py-2.5 px-3 text-right">
                  Stan T5 [{displayUnit}]
                </th>
                <th className="py-2.5 px-3 text-right">Pokrycie</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {ingredients.map((ing) => {
                const row = historyStats.ingTotalsKg.find(
                  (x) => x.ingredientId === ing.id
                );
                const totalKg = row?.totalKg || 0;
                const dailyKg = totalKg / historyStats.daysSpan;
                const stockKg = rawStockMapKg[ing.id];
                const hasStock = typeof stockKg === 'number';
                const coverDays =
                  hasStock && dailyKg > 1 ? stockKg / dailyKg : null;

                return (
                  <tr key={ing.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-medium text-slate-900">
                      {ing.label}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      <div>{formatUnitValue(dailyKg, displayUnit)}</div>
                      <div className="text-[10px] font-light text-slate-400">
                        {formatAltWeight(dailyKg, displayUnit)}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      <div>{formatUnitValue(dailyKg * 7, displayUnit)}</div>
                      <div className="text-[10px] font-light text-slate-400">
                        {formatAltWeight(dailyKg * 7, displayUnit)}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      <div>{formatUnitValue(dailyKg * 14, displayUnit)}</div>
                      <div className="text-[10px] font-light text-slate-400">
                        {formatAltWeight(dailyKg * 14, displayUnit)}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      <div>{formatUnitValue(dailyKg * 21, displayUnit)}</div>
                      <div className="text-[10px] font-light text-slate-400">
                        {formatAltWeight(dailyKg * 21, displayUnit)}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {hasStock ? (
                        <div>
                          <div>{formatUnitValue(stockKg, displayUnit)}</div>
                          <div className="text-[10px] font-light text-slate-400">
                            {formatAltWeight(stockKg, displayUnit)}
                          </div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                        coverDays === null
                          ? 'text-slate-400 font-normal'
                          : coverDays < 7
                          ? 'text-red-700'
                          : coverDays < 14
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {coverDays === null ? '—' : `${Math.round(coverDays)} dni`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
