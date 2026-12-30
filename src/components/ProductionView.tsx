import React, { useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import type {
  BagSkuId,
  BagSkuMeta,
  DisplayUnit,
  IngredientMeta,
  MixId,
  ProductChannel,
  ProductionDayDoc,
  RecipeDoc,
} from '../types';
import { POLISH_MONTHS } from '../lib/constants';
import {
  computeRecipeWeight,
  computeTable3Consumption,
  formatAltWeight,
  formatDec,
  formatShortDatePl,
  formatUnitValue,
  getDayWeekdayShortPl,
  getDaysInMonth,
  isSaturdayDate,
  isSundayDate,
  kgToUnit,
  unitToKg,
} from '../lib/forecastEngine';
import { NumericStepperInput } from './NumericStepperInput';

interface ProductionViewProps {
  channel: ProductChannel;
  setChannel: (c: ProductChannel) => void;
  displayUnit: DisplayUnit;
  monthKey: string;
  setMonthKey: (mk: string) => void;
  productionDays: ProductionDayDoc[];
  recipes: RecipeDoc[];
  ingredients: IngredientMeta[];
  bagSkus: BagSkuMeta[];
  readOnly?: boolean;
  saving: boolean;
  onSaveMonthDays: (days: ProductionDayDoc[]) => Promise<void>;
}

type ProdTab = 'table2' | 'table4' | 'table3';

export const ProductionView: React.FC<ProductionViewProps> = ({
  channel,
  setChannel,
  displayUnit,
  monthKey,
  setMonthKey,
  productionDays,
  recipes,
  ingredients,
  bagSkus,
  readOnly = false,
  saving,
  onSaveMonthDays,
}) => {
  const [tab, setTab] = useState<ProdTab>(
    channel === 'bags' ? 'table4' : 'table2'
  );
  const [table2InputMode, setTable2InputMode] = useState<'unit' | 'bax'>('unit');
  const [includeBagsInT3, setIncludeBagsInT3] = useState(true);
  const [dirtyMap, setDirtyMap] = useState<Record<string, ProductionDayDoc>>({});

  const effectiveTab: ProdTab =
    tab === 'table3'
      ? 'table3'
      : channel === 'bags'
      ? 'table4'
      : channel === 'bax'
      ? 'table2'
      : tab;

  const emptyBax = useMemo(
    () =>
      Object.fromEntries(recipes.map((r) => [r.mixId, 0])) as Record<
        MixId,
        number
      >,
    [recipes]
  );
  const emptyBag = useMemo(
    () =>
      Object.fromEntries(bagSkus.map((s) => [s.id, 0])) as Record<
        BagSkuId,
        number
      >,
    [bagSkus]
  );

  const allDaysInMonth = useMemo(() => getDaysInMonth(monthKey), [monthKey]);

  const mergedByDate = useMemo(() => {
    const map = new Map<string, ProductionDayDoc>();
    for (const dateId of allDaysInMonth) {
      map.set(dateId, {
        dateId,
        monthKey,
        baxProduction: { ...emptyBax },
        bagProductionKg: { ...emptyBag },
        note: '',
      });
    }
    for (const d of productionDays) {
      if (d.monthKey === monthKey) {
        map.set(d.dateId, {
          ...d,
          baxProduction: { ...emptyBax, ...d.baxProduction },
          bagProductionKg: { ...emptyBag, ...d.bagProductionKg },
        });
      }
    }
    for (const [dateId, d] of Object.entries(dirtyMap)) {
      if (d.monthKey === monthKey) {
        map.set(dateId, d);
      }
    }
    return map;
  }, [allDaysInMonth, monthKey, productionDays, dirtyMap, emptyBax, emptyBag]);

  const monthRows = useMemo(
    () => allDaysInMonth.map((dateId) => mergedByDate.get(dateId)!),
    [allDaysInMonth, mergedByDate]
  );

  const recipeWeightMap = useMemo(() => {
    const map: Record<MixId, number> = {};
    for (const r of recipes) {
      map[r.mixId] = computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300;
    }
    return map;
  }, [recipes, ingredients]);

  const table2Sums = useMemo(() => {
    const byMixBax: Record<MixId, number> = { ...emptyBax };
    const byMixKg: Record<MixId, number> = { ...emptyBax };
    let totalBax = 0;
    let totalKg = 0;
    for (const row of monthRows) {
      for (const r of recipes) {
        const v = Number(row.baxProduction[r.mixId]) || 0;
        const wKg = recipeWeightMap[r.mixId] || 1300;
        byMixBax[r.mixId] = (byMixBax[r.mixId] || 0) + v;
        byMixKg[r.mixId] = (byMixKg[r.mixId] || 0) + Math.round(v * wKg);
        totalBax += v;
        totalKg += Math.round(v * wKg);
      }
    }
    return { byMixBax, byMixKg, totalBax, totalKg };
  }, [monthRows, recipes, emptyBax, recipeWeightMap]);

  const table4Sums = useMemo(() => {
    const bySku: Record<BagSkuId, number> = { ...emptyBag };
    let total = 0;
    for (const row of monthRows) {
      for (const s of bagSkus) {
        const v = Number(row.bagProductionKg[s.id]) || 0;
        bySku[s.id] = (bySku[s.id] || 0) + v;
        total += v;
      }
    }
    return { bySku, total };
  }, [monthRows, bagSkus, emptyBag]);

  const table3Rows = useMemo(
    () =>
      computeTable3Consumption(
        monthRows,
        recipes,
        includeBagsInT3,
        ingredients,
        bagSkus
      ),
    [monthRows, recipes, includeBagsInT3, ingredients, bagSkus]
  );

  const table3Totals = useMemo(
    () =>
      table3Rows.reduce(
        (acc, r) => ({
          fromBaxKg: acc.fromBaxKg + r.fromBaxKg,
          fromBagsDirectKg: acc.fromBagsDirectKg + r.fromBagsDirectKg,
          fromBagsMixKg: acc.fromBagsMixKg + r.fromBagsMixKg,
          totalKg: acc.totalKg + r.totalKg,
        }),
        { fromBaxKg: 0, fromBagsDirectKg: 0, fromBagsMixKg: 0, totalKg: 0 }
      ),
    [table3Rows]
  );

  const handleBaxChange = (dateId: string, mixId: MixId, val: number) => {
    const safe = Math.max(0, Number(val.toFixed(4)));
    const current = mergedByDate.get(dateId);
    if (!current) return;
    setDirtyMap((prev) => ({
      ...prev,
      [dateId]: {
        ...current,
        baxProduction: {
          ...current.baxProduction,
          [mixId]: safe,
        },
      },
    }));
  };

  const handleBagChange = (dateId: string, skuId: BagSkuId, val: number) => {
    const safe = Math.max(0, Math.round(val));
    const current = mergedByDate.get(dateId);
    if (!current) return;
    setDirtyMap((prev) => ({
      ...prev,
      [dateId]: {
        ...current,
        bagProductionKg: {
          ...current.bagProductionKg,
          [skuId]: safe,
        },
      },
    }));
  };

  const dirtyList = Object.values(dirtyMap).filter(
    (d) => d.monthKey === monthKey
  );

  const handleSave = async () => {
    if (!dirtyList.length) return;
    await onSaveMonthDays(dirtyList);
    setDirtyMap((prev) => {
      const next = { ...prev };
      for (const d of dirtyList) {
        delete next[d.dateId];
      }
      return next;
    });
  };

  const [yearStr, mStr] = monthKey.split('-');
  const monthIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
  const monthHeading = `${POLISH_MONTHS[monthIdx]} ${yearStr}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Produkcja i zużycie — {monthHeading}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            <span>
              Baxy (T2): {formatUnitValue(table2Sums.totalKg, displayUnit)} (
              {formatDec(table2Sums.totalBax, 2)} bax)
            </span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              Worki (T4): {formatUnitValue(table4Sums.total, displayUnit)}
            </span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              Zużycie (T3): {formatUnitValue(table3Totals.totalKg, displayUnit)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => {
              if (e.target.value) setMonthKey(e.target.value);
            }}
            aria-label="Wybierz miesiąc"
            className="px-3 py-1.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-md"
          />
          {!readOnly && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || dirtyList.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {dirtyList.length > 0
                ? `Zapisz zmiany (${dirtyList.length} dni)`
                : 'Brak zmian'}
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation segmented buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setTab('table2');
              setChannel('bax');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              effectiveTab === 'table2'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Baxy (Tabela 2) [szt. / {displayUnit}]
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('table4');
              setChannel('bags');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              effectiveTab === 'table4'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Worki 25 kg (Tabela 4) [{displayUnit}]
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('table3');
              setChannel('all');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              effectiveTab === 'table3'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Zużycie (Tabela 3) [{displayUnit}]
          </button>
        </div>

        {effectiveTab === 'table2' && (
          <div className="inline-flex items-center gap-1 text-xs text-slate-600">
            <span className="mr-1">Wpisuj jako:</span>
            <button
              type="button"
              onClick={() => setTable2InputMode('unit')}
              className={`px-2.5 py-1 rounded border text-xs cursor-pointer transition-colors ${
                table2InputMode === 'unit'
                  ? 'bg-emerald-700 text-white border-emerald-700 font-medium'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {displayUnit}
            </button>
            <button
              type="button"
              onClick={() => setTable2InputMode('bax')}
              className={`px-2.5 py-1 rounded border text-xs cursor-pointer transition-colors ${
                table2InputMode === 'bax'
                  ? 'bg-emerald-700 text-white border-emerald-700 font-medium'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              }`}
            >
              szt. bax
            </button>
          </div>
        )}

        {effectiveTab === 'table3' && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeBagsInT3}
              onChange={(e) => setIncludeBagsInT3(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
            />
            <span>Dolicz surowce i mieszanki z worków (Tabela 4)</span>
          </label>
        )}
      </div>

      {/* TABLE 2: Daily Baxes */}
      {effectiveTab === 'table2' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto excel-grid-scroll max-h-[68vh]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                <tr className="text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap sticky left-0 bg-slate-50 z-10">
                    Data
                  </th>
                  {recipes.map((r) => {
                    const wKg = recipeWeightMap[r.mixId] || 1300;
                    return (
                      <th
                        key={r.mixId}
                        className="py-2.5 px-3 text-right whitespace-nowrap"
                      >
                        <div>{r.mixId}</div>
                        <div className="text-[10px] font-light text-slate-400">
                          {table2InputMode === 'unit'
                            ? `[${displayUnit}] · 1 bax = ${formatUnitValue(wKg, displayUnit)}`
                            : `szt. bax (${formatUnitValue(wKg, displayUnit)})`}
                        </div>
                      </th>
                    );
                  })}
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Suma dnia [{displayUnit}]
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {monthRows.map((row) => {
                  const isSun = isSundayDate(row.dateId);
                  const isSat = isSaturdayDate(row.dateId);
                  const rowSumBax = recipes.reduce(
                    (s, r) => s + (Number(row.baxProduction[r.mixId]) || 0),
                    0
                  );
                  const rowSumKg = recipes.reduce(
                    (s, r) =>
                      s +
                      Math.round(
                        (Number(row.baxProduction[r.mixId]) || 0) *
                          (recipeWeightMap[r.mixId] || 1300)
                      ),
                    0
                  );
                  const isDirty = Boolean(dirtyMap[row.dateId]);
                  return (
                    <tr
                      key={row.dateId}
                      className={
                        isSun
                          ? 'bg-amber-50/70'
                          : isSat
                          ? 'bg-slate-50/60'
                          : isDirty
                          ? 'bg-emerald-50/30'
                          : 'hover:bg-slate-50/50'
                      }
                    >
                      <td
                        className={`py-1.5 px-3 font-mono tabular-nums whitespace-nowrap sticky left-0 z-10 ${
                          isSun
                            ? 'bg-amber-50/90 text-amber-900 font-medium'
                            : isSat
                            ? 'bg-slate-50 text-slate-600'
                            : 'bg-white text-slate-900'
                        }`}
                      >
                        {formatShortDatePl(row.dateId)}{' '}
                        <span className="text-slate-400">
                          {getDayWeekdayShortPl(row.dateId)}
                        </span>
                      </td>
                      {recipes.map((r) => {
                        const valBax = Number(row.baxProduction[r.mixId]) || 0;
                        const wKg = recipeWeightMap[r.mixId] || 1300;
                        const cellKg = Math.round(valBax * wKg);
                        const looksTooHigh = valBax >= 100;
                        const stepVal =
                          table2InputMode === 'bax'
                            ? 1
                            : displayUnit === 't'
                            ? Number((wKg / 1000).toFixed(3))
                            : wKg;
                        const inputVal =
                          table2InputMode === 'bax'
                            ? Number(valBax.toFixed(2))
                            : kgToUnit(cellKg, displayUnit);
                        const precisionVal =
                          table2InputMode === 'bax'
                            ? 2
                            : displayUnit === 't'
                            ? 3
                            : 0;
                        return (
                          <td key={r.mixId} className="py-1 px-2 text-right">
                            <NumericStepperInput
                              value={inputVal}
                              step={stepVal}
                              precision={precisionVal}
                              allowEmptyZero
                              disabled={readOnly}
                              ariaLabel={`${row.dateId} ${r.mixId}`}
                              className={
                                looksTooHigh
                                  ? 'border-amber-400 bg-amber-50'
                                  : valBax > 0
                                  ? 'border-emerald-300 bg-emerald-50/50'
                                  : ''
                              }
                              inputClassName={`${
                                table2InputMode === 'unit' ? 'w-20' : 'w-14'
                              } ${
                                looksTooHigh
                                  ? 'text-amber-900 font-semibold'
                                  : valBax > 0
                                  ? 'text-emerald-950 font-medium'
                                  : 'text-slate-500'
                              }`}
                              onChange={(next) => {
                                if (table2InputMode === 'bax') {
                                  handleBaxChange(row.dateId, r.mixId, next);
                                } else {
                                  const nextKg = unitToKg(next, displayUnit);
                                  handleBaxChange(
                                    row.dateId,
                                    r.mixId,
                                    wKg > 0 ? nextKg / wKg : 0
                                  );
                                }
                              }}
                            />
                            {valBax > 0 && (
                              <div
                                className={`text-[10px] font-light font-mono pr-1 whitespace-nowrap ${
                                  looksTooHigh
                                    ? 'text-amber-700 font-medium'
                                    : 'text-slate-400'
                                }`}
                              >
                                {table2InputMode === 'unit'
                                  ? formatAltWeight(
                                      cellKg,
                                      displayUnit,
                                      `${formatDec(valBax, 2)} bax`
                                    )
                                  : formatUnitValue(cellKg, displayUnit)}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {formatUnitValue(rowSumKg, displayUnit)}
                        </div>
                        {rowSumBax > 0 && (
                          <div className="text-[10px] font-light text-slate-400">
                            {formatAltWeight(
                              rowSumKg,
                              displayUnit,
                              `${formatDec(rowSumBax, 2)} bax`
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="sticky bottom-0 bg-slate-100 border-t border-slate-300 text-xs font-semibold text-slate-900 z-10">
                <tr>
                  <td className="py-2.5 px-3 sticky left-0 bg-slate-100 z-10">
                    SUMA [{displayUnit}]
                  </td>
                  {recipes.map((r) => (
                    <td
                      key={r.mixId}
                      className="py-2 px-3 text-right font-mono tabular-nums"
                    >
                      <div>{formatUnitValue(table2Sums.byMixKg[r.mixId] || 0, displayUnit)}</div>
                      <div className="text-[10px] font-light text-slate-500">
                        {formatDec(table2Sums.byMixBax[r.mixId] || 0, 2)} bax
                      </div>
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                    <div>{formatUnitValue(table2Sums.totalKg, displayUnit)}</div>
                    <div className="text-[10px] font-light text-slate-500">
                      {formatAltWeight(
                        table2Sums.totalKg,
                        displayUnit,
                        `${formatDec(table2Sums.totalBax, 2)} bax`
                      )}
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TABLE 4: Daily Bags */}
      {effectiveTab === 'table4' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto excel-grid-scroll max-h-[68vh]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                <tr className="text-[11px] font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap sticky left-0 bg-slate-50 z-10">
                    Data
                  </th>
                  {bagSkus.map((sku) => (
                    <th
                      key={sku.id}
                      className="py-2.5 px-2 text-right whitespace-nowrap min-w-[112px]"
                    >
                      <div>{sku.label}</div>
                      <div className="text-[10px] font-light text-slate-400">
                        [{displayUnit}] · {sku.kind === 'mix' ? sku.mixId : 'Surowiec'}
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Suma [{displayUnit}]
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {monthRows.map((row) => {
                  const isSun = isSundayDate(row.dateId);
                  const isSat = isSaturdayDate(row.dateId);
                  const rowSum = bagSkus.reduce(
                    (s, sku) => s + (Number(row.bagProductionKg[sku.id]) || 0),
                    0
                  );
                  return (
                    <tr
                      key={row.dateId}
                      className={
                        isSun
                          ? 'bg-amber-50/70'
                          : isSat
                          ? 'bg-slate-50/60'
                          : 'hover:bg-slate-50/50'
                      }
                    >
                      <td
                        className={`py-1.5 px-3 font-mono tabular-nums whitespace-nowrap sticky left-0 z-10 ${
                          isSun
                            ? 'bg-amber-50/90 text-amber-900 font-medium'
                            : isSat
                            ? 'bg-slate-50 text-slate-600'
                            : 'bg-white text-slate-900'
                        }`}
                      >
                        {formatShortDatePl(row.dateId)}
                      </td>
                      {bagSkus.map((sku) => {
                        const valKg = row.bagProductionKg[sku.id] || 0;
                        const bags = valKg > 0 ? valKg / sku.bagWeightKg : 0;
                        const stepVal =
                          displayUnit === 't'
                            ? Number((sku.bagWeightKg / 1000).toFixed(3))
                            : sku.bagWeightKg;
                        return (
                          <td key={sku.id} className="py-1 px-1.5 text-right">
                            <NumericStepperInput
                              value={kgToUnit(valKg, displayUnit)}
                              step={stepVal}
                              precision={displayUnit === 't' ? 3 : 0}
                              allowEmptyZero
                              disabled={readOnly}
                              ariaLabel={`${row.dateId} ${sku.label}`}
                              className={
                                valKg > 0 ? 'border-emerald-300 bg-emerald-50/50' : ''
                              }
                              inputClassName={`w-16 ${
                                valKg > 0
                                  ? 'text-emerald-950 font-medium'
                                  : 'text-slate-500'
                              }`}
                              onChange={(next) =>
                                handleBagChange(
                                  row.dateId,
                                  sku.id,
                                  unitToKg(next, displayUnit)
                                )
                              }
                            />
                            {valKg > 0 && (
                              <div className="text-[10px] font-light font-mono text-slate-400 pr-1">
                                {formatAltWeight(
                                  valKg,
                                  displayUnit,
                                  `${formatDec(bags)} w.`
                                )}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {formatUnitValue(rowSum, displayUnit)}
                        </div>
                        {rowSum > 0 && (
                          <div className="text-[10px] font-light text-slate-400">
                            {formatAltWeight(rowSum, displayUnit)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="sticky bottom-0 bg-slate-100 border-t border-slate-300 text-xs font-semibold text-slate-900 z-10">
                <tr>
                  <td className="py-2.5 px-3 sticky left-0 bg-slate-100 z-10">
                    SUMA [{displayUnit}]
                  </td>
                  {bagSkus.map((sku) => (
                    <td
                      key={sku.id}
                      className="py-2 px-2 text-right font-mono tabular-nums"
                    >
                      <div>
                        {formatUnitValue(table4Sums.bySku[sku.id] || 0, displayUnit)}
                      </div>
                      <div className="text-[10px] font-light text-slate-500">
                        {formatAltWeight(table4Sums.bySku[sku.id] || 0, displayUnit)}
                      </div>
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <div>{formatUnitValue(table4Sums.total, displayUnit)}</div>
                    <div className="text-[10px] font-light text-slate-500">
                      {formatAltWeight(table4Sums.total, displayUnit)}
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TABLE 3: Auto-computed Ingredient Consumption */}
      {effectiveTab === 'table3' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden max-w-4xl">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Tabela 3 — Miesięczne zużycie składników ({monthHeading})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Wartości główne w jednostce <strong>{displayUnit}</strong>; poniżej
              cienkim drukiem przelicznik.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3">Składnik</th>
                  <th className="py-2.5 px-3 text-right">
                    Baxy (T2) [{displayUnit}]
                  </th>
                  {includeBagsInT3 && (
                    <>
                      <th className="py-2.5 px-3 text-right">
                        Worki jedn. [{displayUnit}]
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        Worki miesz. [{displayUnit}]
                      </th>
                    </>
                  )}
                  <th className="py-2.5 px-3 text-right">
                    Razem [{displayUnit}]
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {table3Rows.map((row) => (
                  <tr key={row.ingredientId} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-medium text-slate-900">
                      {row.label}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      <div>{formatUnitValue(row.fromBaxKg, displayUnit)}</div>
                      {row.fromBaxKg > 0 && (
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(row.fromBaxKg, displayUnit)}
                        </div>
                      )}
                    </td>
                    {includeBagsInT3 && (
                      <>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                          <div>
                            {formatUnitValue(row.fromBagsDirectKg, displayUnit)}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                          <div>
                            {formatUnitValue(row.fromBagsMixKg, displayUnit)}
                          </div>
                        </td>
                      </>
                    )}
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      <div className="font-semibold text-slate-900">
                        {formatUnitValue(row.totalKg, displayUnit)}
                      </div>
                      <div className="text-[10px] font-light text-slate-400">
                        {formatAltWeight(row.totalKg, displayUnit)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 text-sm font-semibold text-slate-900">
                  <td className="py-2.5 px-3">SUMA</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {formatUnitValue(table3Totals.fromBaxKg, displayUnit)}
                  </td>
                  {includeBagsInT3 && (
                    <>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatUnitValue(
                          table3Totals.fromBagsDirectKg,
                          displayUnit
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatUnitValue(
                          table3Totals.fromBagsMixKg,
                          displayUnit
                        )}
                      </td>
                    </>
                  )}
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    <div>
                      {formatUnitValue(table3Totals.totalKg, displayUnit)}
                    </div>
                    <div className="text-[10px] font-light text-slate-500">
                      {formatAltWeight(table3Totals.totalKg, displayUnit)}
                    </div>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
