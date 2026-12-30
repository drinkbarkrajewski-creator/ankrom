import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, History, Save } from 'lucide-react';
import type {
  BagSkuMeta,
  ClosingStockDayDoc,
  DisplayUnit,
  IngredientMeta,
  InventoryDayDoc,
  ProductChannel,
  ProductionDayDoc,
  RecipeDoc,
} from '../types';
import {
  computeRecipeWeight,
  formatAltWeight,
  formatDec,
  formatShortDatePl,
  formatUnitNumber,
  formatUnitValue,
  getInventoryItemTotalKg,
  getMixInventoryId,
  getUnitPrecision,
  kgToUnit,
  unitToKg,
} from '../lib/forecastEngine';
import { NumericStepperInput } from './NumericStepperInput';

interface ClosingStockViewProps {
  channel: ProductChannel;
  setChannel: (c: ProductChannel) => void;
  displayUnit: DisplayUnit;
  recipes: RecipeDoc[];
  ingredients: IngredientMeta[];
  bagSkus: BagSkuMeta[];
  productionDays: ProductionDayDoc[];
  latestInventory: InventoryDayDoc | null;
  bagStockKg: Record<string, number>;
  closingStockDays: ClosingStockDayDoc[];
  includeKjInInventory: boolean;
  readOnly?: boolean;
  saving: boolean;
  onSaveClosingDay: (doc: ClosingStockDayDoc) => Promise<void>;
  onGoToProduction?: (monthKey: string) => void;
  onFixDayBaxValues?: (dateId: string, mode: 'as_kg' | 'div_1000') => void;
}

interface LineDraft {
  openingKg: number;
  producedKg: number;
  producedFromProd: boolean;
  issuedKg: number; // rozchód
  overrideClosingKg: number | null;
}

export const ClosingStockView: React.FC<ClosingStockViewProps> = ({
  channel,
  setChannel,
  displayUnit,
  recipes,
  ingredients,
  bagSkus,
  productionDays,
  latestInventory,
  bagStockKg,
  closingStockDays,
  includeKjInInventory,
  readOnly = false,
  saving,
  onSaveClosingDay,
  onGoToProduction,
  onFixDayBaxValues,
}) => {
  const defaultDate = useMemo(() => {
    if (productionDays.length > 0) {
      const sorted = [...productionDays].sort((a, b) =>
        b.dateId.localeCompare(a.dateId)
      );
      return sorted[0].dateId;
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;
  }, [productionDays]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultDate);
  const [note, setNote] = useState<string>('');
  const [baxDraft, setBaxDraft] = useState<Record<string, LineDraft>>({});
  const [bagDraft, setBagDraft] = useState<Record<string, LineDraft>>({});
  const [dirty, setDirty] = useState(false);

  const selectedMonthKey = selectedDate.slice(0, 7);
  const uPrec = getUnitPrecision(displayUnit);

  const activeProdDatesInMonth = useMemo(() => {
    return productionDays
      .filter((d) => d.monthKey === selectedMonthKey)
      .map((d) => {
        const baxCount = Object.values(d.baxProduction || {}).reduce(
          (s, v) => s + (Number(v) || 0),
          0
        );
        const bagKg = Object.values(d.bagProductionKg || {}).reduce(
          (s, v) => s + (Number(v) || 0),
          0
        );
        return { dateId: d.dateId, baxCount, bagKg };
      })
      .filter((x) => x.baxCount > 0 || x.bagKg > 0)
      .sort((a, b) => a.dateId.localeCompare(b.dateId));
  }, [productionDays, selectedMonthKey]);

  const existingForDate = useMemo(
    () => closingStockDays.find((d) => d.dateId === selectedDate) || null,
    [closingStockDays, selectedDate]
  );

  const prevClosing = useMemo(() => {
    const earlier = [...closingStockDays]
      .filter((d) => d.dateId < selectedDate)
      .sort((a, b) => b.dateId.localeCompare(a.dateId));
    return earlier[0] || null;
  }, [closingStockDays, selectedDate]);

  const prodForDate = useMemo(
    () => productionDays.find((d) => d.dateId === selectedDate) || null,
    [productionDays, selectedDate]
  );

  useEffect(() => {
    let syncedFromProdDiff = false;
    const nextBax: Record<string, LineDraft> = {};

    for (const r of recipes) {
      const wKg = computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300;
      const producedBax = Number(prodForDate?.baxProduction?.[r.mixId]) || 0;
      const liveProducedKg = Math.round(producedBax * wKg);

      const savedLine = existingForDate?.baxLines?.[r.mixId];
      if (savedLine) {
        const useLive = liveProducedKg > 0;
        const producedKg = useLive ? liveProducedKg : savedLine.producedKg;
        if (useLive && liveProducedKg !== savedLine.producedKg) {
          syncedFromProdDiff = true;
        }
        nextBax[r.mixId] = {
          openingKg: savedLine.openingKg,
          producedKg,
          producedFromProd: useLive && liveProducedKg > 0,
          issuedKg: savedLine.issuedKg,
          overrideClosingKg: null,
        };
      } else {
        const prevLine = prevClosing?.baxLines?.[r.mixId];
        const invId = getMixInventoryId(r.mixId);
        const tracked = r.mixId !== 'KJ' || includeKjInInventory;
        const fallbackOpening = tracked
          ? Math.round(
              getInventoryItemTotalKg(latestInventory?.items?.[invId], wKg)
            )
          : 0;
        nextBax[r.mixId] = {
          openingKg: prevLine ? prevLine.closingKg : fallbackOpening,
          producedKg: liveProducedKg,
          producedFromProd: liveProducedKg > 0,
          issuedKg: 0,
          overrideClosingKg: null,
        };
      }
    }

    const nextBag: Record<string, LineDraft> = {};
    for (const sku of bagSkus) {
      const liveProducedKg = Math.round(
        Number(prodForDate?.bagProductionKg?.[sku.id]) || 0
      );
      const savedLine = existingForDate?.bagLines?.[sku.id];
      if (savedLine) {
        const useLive = liveProducedKg > 0;
        const producedKg = useLive ? liveProducedKg : savedLine.producedKg;
        if (useLive && liveProducedKg !== savedLine.producedKg) {
          syncedFromProdDiff = true;
        }
        nextBag[sku.id] = {
          openingKg: savedLine.openingKg,
          producedKg,
          producedFromProd: useLive && liveProducedKg > 0,
          issuedKg: savedLine.issuedKg,
          overrideClosingKg: null,
        };
      } else {
        const prevLine = prevClosing?.bagLines?.[sku.id];
        nextBag[sku.id] = {
          openingKg: prevLine
            ? prevLine.closingKg
            : Math.round(Number(bagStockKg[sku.id]) || 0),
          producedKg: liveProducedKg,
          producedFromProd: liveProducedKg > 0,
          issuedKg: 0,
          overrideClosingKg: null,
        };
      }
    }

    setBaxDraft(nextBax);
    setBagDraft(nextBag);
    setNote(existingForDate?.note || '');
    setDirty(syncedFromProdDiff);
  }, [
    selectedDate,
    existingForDate,
    prevClosing,
    prodForDate,
    recipes,
    ingredients,
    bagSkus,
    latestInventory,
    bagStockKg,
    includeKjInInventory,
  ]);

  const computeClosing = (line: LineDraft | undefined): number => {
    if (!line) return 0;
    if (line.overrideClosingKg !== null) {
      return Math.max(0, line.overrideClosingKg);
    }
    return Math.max(0, line.openingKg + line.producedKg - line.issuedKg);
  };

  const applyClosingEdit = (line: LineDraft, nextClosingKg: number): LineDraft => {
    const safeClosing = Math.max(0, Math.round(nextClosingKg));
    const available = line.openingKg + line.producedKg;
    if (safeClosing <= available) {
      return {
        ...line,
        issuedKg: available - safeClosing,
        overrideClosingKg: null,
      };
    }
    return {
      ...line,
      issuedKg: 0,
      overrideClosingKg: safeClosing,
    };
  };

  const updateBaxLine = (
    mixId: string,
    updater: (cur: LineDraft) => LineDraft
  ) => {
    setBaxDraft((prev) => {
      const cur: LineDraft = prev[mixId] || {
        openingKg: 0,
        producedKg: 0,
        producedFromProd: false,
        issuedKg: 0,
        overrideClosingKg: null,
      };
      return { ...prev, [mixId]: updater(cur) };
    });
    setDirty(true);
  };

  const updateBagLine = (
    skuId: string,
    updater: (cur: LineDraft) => LineDraft
  ) => {
    setBagDraft((prev) => {
      const cur: LineDraft = prev[skuId] || {
        openingKg: 0,
        producedKg: 0,
        producedFromProd: false,
        issuedKg: 0,
        overrideClosingKg: null,
      };
      return { ...prev, [skuId]: updater(cur) };
    });
    setDirty(true);
  };

  const summary = useMemo(() => {
    let baxOpeningKg = 0;
    let baxProducedKg = 0;
    let baxIssuedKg = 0;
    let baxClosingKg = 0;
    for (const r of recipes) {
      const l = baxDraft[r.mixId];
      if (!l) continue;
      baxOpeningKg += l.openingKg;
      baxProducedKg += l.producedKg;
      baxIssuedKg += l.issuedKg;
      baxClosingKg += computeClosing(l);
    }

    let bagOpeningKg = 0;
    let bagProducedKg = 0;
    let bagIssuedKg = 0;
    let bagClosingKg = 0;
    for (const s of bagSkus) {
      const l = bagDraft[s.id];
      if (!l) continue;
      bagOpeningKg += l.openingKg;
      bagProducedKg += l.producedKg;
      bagIssuedKg += l.issuedKg;
      bagClosingKg += computeClosing(l);
    }

    return {
      baxOpeningKg,
      baxProducedKg,
      baxIssuedKg,
      baxClosingKg,
      bagOpeningKg,
      bagProducedKg,
      bagIssuedKg,
      bagClosingKg,
      grandIssuedKg: baxIssuedKg + bagIssuedKg,
      grandClosingKg: baxClosingKg + bagClosingKg,
    };
  }, [recipes, bagSkus, baxDraft, bagDraft]);

  const handleSave = async () => {
    const baxLines: ClosingStockDayDoc['baxLines'] = {};
    for (const r of recipes) {
      const l = baxDraft[r.mixId] || {
        openingKg: 0,
        producedKg: 0,
        producedFromProd: false,
        issuedKg: 0,
        overrideClosingKg: null,
      };
      baxLines[r.mixId] = {
        openingKg: Math.round(l.openingKg),
        producedKg: Math.round(l.producedKg),
        issuedKg: Math.round(l.issuedKg),
        closingKg: Math.round(computeClosing(l)),
      };
    }

    const bagLines: ClosingStockDayDoc['bagLines'] = {};
    for (const s of bagSkus) {
      const l = bagDraft[s.id] || {
        openingKg: 0,
        producedKg: 0,
        producedFromProd: false,
        issuedKg: 0,
        overrideClosingKg: null,
      };
      bagLines[s.id] = {
        openingKg: Math.round(l.openingKg),
        producedKg: Math.round(l.producedKg),
        issuedKg: Math.round(l.issuedKg),
        closingKg: Math.round(computeClosing(l)),
      };
    }

    await onSaveClosingDay({
      dateId: selectedDate,
      baxLines,
      bagLines,
      note: note.trim().slice(0, 300),
      savedAt: new Date().toISOString(),
    });
    setDirty(false);
  };

  const sortedHistory = useMemo(
    () => [...closingStockDays].sort((a, b) => b.dateId.localeCompare(a.dateId)),
    [closingStockDays]
  );

  const dayBaxTotal = useMemo(() => {
    if (!prodForDate) return 0;
    return Object.values(prodForDate.baxProduction || {}).reduce(
      (s, v) => s + (Number(v) || 0),
      0
    );
  }, [prodForDate]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Stany końcowe dnia
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            <span>
              Wyprodukowane przenosi się automatycznie z zakładki Produkcja.
            </span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              Wpisanie <strong>Stanu końcowego</strong> automatycznie zapisuje
              różnicę jako <strong>Rozchód</strong>.
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(e.target.value);
            }}
            aria-label="Data stanu końcowego"
            className="px-3 py-1.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-md"
          />
          {onGoToProduction && (
            <button
              type="button"
              onClick={() => onGoToProduction(selectedMonthKey)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Otwórz Produkcję
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {dirty || !existingForDate
                ? 'Zapisz stan końcowy'
                : 'Nadpisz zapis'}
            </button>
          )}
        </div>
      </div>

      {/* Quick picker of days with production entries */}
      {activeProdDatesInMonth.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-slate-600 mr-1">
            Dni z wpisaną produkcją ({selectedMonthKey}):
          </span>
          {activeProdDatesInMonth.map((item) => {
            const active = item.dateId === selectedDate;
            const saved = closingStockDays.some((d) => d.dateId === item.dateId);
            return (
              <button
                key={item.dateId}
                type="button"
                onClick={() => setSelectedDate(item.dateId)}
                className={`px-2.5 py-1 rounded-md border font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : saved
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {item.dateId.slice(8, 10)}.{item.dateId.slice(5, 7)}
                {item.baxCount > 0 ? ` · ${formatDec(item.baxCount, 2)} bax` : ''}
                {item.bagKg > 0
                  ? ` · ${formatUnitValue(item.bagKg, displayUnit)}`
                  : ''}
              </button>
            );
          })}
        </div>
      )}

      {/* Non-blocking sanity hint if user likely typed kg instead of baxes in Produkcja (T2) */}
      {dayBaxTotal >= 100 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              W dniu <strong>{formatShortDatePl(selectedDate)}</strong> zapisano w
              Tabeli 2{' '}
              <strong className="font-mono">{formatDec(dayBaxTotal, 2)} bax</strong>{' '}
              ({formatUnitValue(summary.baxProducedKg, displayUnit)}). Wpisane
              liczby (np. 1000, 2000, 1500) zostały pomnożone przez wagę baxa
              (~1 300 kg). Wybierz jak je przeliczyć:
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onFixDayBaxValues && !readOnly && (
              <>
                <button
                  type="button"
                  onClick={() => onFixDayBaxValues(selectedDate, 'as_kg')}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-amber-700 rounded-md hover:bg-amber-800 cursor-pointer whitespace-nowrap"
                >
                  Potraktuj wpisane jako kg
                </button>
                <button
                  type="button"
                  onClick={() => onFixDayBaxValues(selectedDate, 'div_1000')}
                  className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                >
                  Podziel ÷ 1000 (szt. bax)
                </button>
              </>
            )}
            {onGoToProduction && (
              <button
                type="button"
                onClick={() => onGoToProduction(selectedMonthKey)}
                className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 cursor-pointer whitespace-nowrap"
              >
                Otwórz Produkcję
              </button>
            )}
          </div>
        </div>
      )}

      {/* Channel Split + Info */}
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

        <div className="text-xs text-slate-500">
          Jednostka: <strong className="text-slate-700">{displayUnit}</strong>{' '}
          (zmiana w Ustawieniach)
        </div>
      </div>

      {/* Summary KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Baxy — wyprodukowane</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-emerald-700">
              {summary.baxProducedKg > 0 ? '+' : ''}
              {formatUnitNumber(summary.baxProducedKg, displayUnit)}
            </span>
            <span className="text-xs text-slate-500">{displayUnit}</span>
          </div>
          <div className="text-[11px] font-light font-mono text-slate-400 mt-0.5">
            {formatAltWeight(summary.baxProducedKg, displayUnit)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Worki — wyprodukowane</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-emerald-700">
              {summary.bagProducedKg > 0 ? '+' : ''}
              {formatUnitNumber(summary.bagProducedKg, displayUnit)}
            </span>
            <span className="text-xs text-slate-500">{displayUnit}</span>
          </div>
          <div className="text-[11px] font-light font-mono text-slate-400 mt-0.5">
            {formatAltWeight(summary.bagProducedKg, displayUnit)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Razem rozchód</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`text-2xl font-semibold font-mono tabular-nums ${
                summary.grandIssuedKg > 0 ? 'text-amber-800' : 'text-slate-900'
              }`}
            >
              {summary.grandIssuedKg > 0 ? '−' : ''}
              {formatUnitNumber(summary.grandIssuedKg, displayUnit)}
            </span>
            <span className="text-xs text-slate-500">{displayUnit}</span>
          </div>
          <div className="text-[11px] font-light font-mono text-slate-400 mt-0.5">
            {formatAltWeight(summary.grandIssuedKg, displayUnit)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Stan końcowy razem</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {formatUnitNumber(summary.grandClosingKg, displayUnit)}
            </span>
            <span className="text-xs text-slate-500">{displayUnit}</span>
          </div>
          <div className="text-[11px] font-light font-mono text-slate-400 mt-0.5">
            baxy {formatUnitValue(summary.baxClosingKg, displayUnit)} · worki{' '}
            {formatUnitValue(summary.bagClosingKg, displayUnit)}
          </div>
        </div>
      </div>

      {/* BAXY table */}
      {channel !== 'bags' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Baxy — stan końcowy ({formatShortDatePl(selectedDate)})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Wartości w jednostce <strong>{displayUnit}</strong>; poniżej
              cienkim drukiem przelicznik. Wpisanie stanu końcowego wylicza{' '}
              <strong>Rozchód</strong>.
            </p>
          </div>
          <div className="overflow-x-auto excel-grid-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap">Mieszanka</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Stan początkowy [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    + Wyprodukowane [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    − Rozchód [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    = Stan końcowy [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Podsumowanie [{displayUnit}]
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {recipes.map((r) => {
                  const wKg =
                    computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300;
                  const stepVal =
                    displayUnit === 't' ? Number((wKg / 1000).toFixed(2)) : wKg;
                  const line = baxDraft[r.mixId] || {
                    openingKg: 0,
                    producedKg: 0,
                    producedFromProd: false,
                    issuedKg: 0,
                    overrideClosingKg: null,
                  };
                  const closingKg = computeClosing(line);
                  const closingBax = closingKg / wKg;
                  const exceedsAvailable = line.overrideClosingKg !== null;
                  return (
                    <tr key={r.mixId} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 text-sm">
                          {r.mixId}
                        </div>
                        <div className="text-[11px] font-light font-mono text-slate-400">
                          1 bax = {formatUnitValue(wKg, displayUnit)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <NumericStepperInput
                          value={kgToUnit(line.openingKg, displayUnit)}
                          step={stepVal}
                          precision={uPrec}
                          disabled={readOnly}
                          ariaLabel={`Stan początkowy ${r.mixId}`}
                          inputClassName="w-24"
                          onChange={(val) =>
                            updateBaxLine(r.mixId, (cur) => ({
                              ...cur,
                              openingKg: unitToKg(val, displayUnit),
                              overrideClosingKg: null,
                            }))
                          }
                        />
                        <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5 pr-1">
                          {formatAltWeight(
                            line.openingKg,
                            displayUnit,
                            `${formatDec(line.openingKg / wKg)} bax`
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <NumericStepperInput
                          value={kgToUnit(line.producedKg, displayUnit)}
                          step={stepVal}
                          precision={uPrec}
                          disabled={readOnly}
                          ariaLabel={`Wyprodukowane baxy ${r.mixId}`}
                          className={
                            line.producedFromProd
                              ? 'border-emerald-300 bg-emerald-50/40'
                              : ''
                          }
                          inputClassName="w-24 text-emerald-800 font-medium"
                          onChange={(val) =>
                            updateBaxLine(r.mixId, (cur) => ({
                              ...cur,
                              producedKg: unitToKg(val, displayUnit),
                              producedFromProd: false,
                              overrideClosingKg: null,
                            }))
                          }
                        />
                        <div className="text-[10px] font-light font-mono mt-0.5 pr-1">
                          <span className="text-slate-400">
                            {formatAltWeight(
                              line.producedKg,
                              displayUnit,
                              `${formatDec(line.producedKg / wKg)} bax`
                            )}
                          </span>
                          {line.producedFromProd && (
                            <span className="text-emerald-700 font-normal ml-1">
                              · z Produkcji
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <NumericStepperInput
                          value={kgToUnit(line.issuedKg, displayUnit)}
                          step={displayUnit === 't' ? 0.5 : 100}
                          precision={uPrec}
                          disabled={readOnly}
                          ariaLabel={`Rozchód ${r.mixId}`}
                          className={
                            line.issuedKg > 0
                              ? 'border-amber-300 bg-amber-50/40'
                              : ''
                          }
                          inputClassName={`w-24 ${
                            line.issuedKg > 0
                              ? 'text-amber-900 font-semibold'
                              : ''
                          }`}
                          onChange={(val) =>
                            updateBaxLine(r.mixId, (cur) => ({
                              ...cur,
                              issuedKg: unitToKg(val, displayUnit),
                              overrideClosingKg: null,
                            }))
                          }
                        />
                        <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5 pr-1">
                          {formatAltWeight(line.issuedKg, displayUnit)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <NumericStepperInput
                          value={kgToUnit(closingKg, displayUnit)}
                          step={stepVal}
                          precision={uPrec}
                          disabled={readOnly}
                          ariaLabel={`Stan końcowy ${r.mixId}`}
                          inputClassName="w-24 font-semibold text-slate-900"
                          onChange={(val) =>
                            updateBaxLine(r.mixId, (cur) =>
                              applyClosingEdit(cur, unitToKg(val, displayUnit))
                            )
                          }
                        />
                        <div
                          className={`text-[10px] font-light mt-0.5 pr-1 ${
                            exceedsAvailable
                              ? 'text-amber-700 font-normal'
                              : 'text-slate-400'
                          }`}
                        >
                          {exceedsAvailable
                            ? 'powyżej pocz.+wyprod.'
                            : formatAltWeight(closingKg, displayUnit)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatUnitValue(closingKg, displayUnit)}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(
                            closingKg,
                            displayUnit,
                            `${formatDec(closingBax)} bax`
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 font-mono tabular-nums">
                  <td className="py-2.5 px-3 font-sans">SUMA BAXY</td>
                  <td className="py-2.5 px-3 text-right">
                    {formatUnitValue(summary.baxOpeningKg, displayUnit)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-700">
                    {formatUnitValue(summary.baxProducedKg, displayUnit, {
                      signed: true,
                    })}
                  </td>
                  <td className="py-2.5 px-3 text-right text-amber-800">
                    {summary.baxIssuedKg > 0 ? '−' : ''}
                    {formatUnitValue(summary.baxIssuedKg, displayUnit)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatUnitValue(summary.baxClosingKg, displayUnit)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-light text-slate-500">
                    {formatAltWeight(summary.baxClosingKg, displayUnit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* WORKI table */}
      {channel !== 'bax' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Worki 25 / 30 / 20 kg — stan końcowy (
              {formatShortDatePl(selectedDate)})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jednolita jednostka: <strong>{displayUnit}</strong>; poniżej
              cienkim drukiem przelicznik i liczba worków.
            </p>
          </div>
          <div className="overflow-x-auto excel-grid-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    Produkt (worek)
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Stan początkowy [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    + Wyprodukowane [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    − Rozchód [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    = Stan końcowy [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Podsumowanie [{displayUnit}]
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {bagSkus.map((sku) => {
                  const stepVal =
                    displayUnit === 't'
                      ? Number((sku.bagWeightKg / 1000).toFixed(3))
                      : sku.bagWeightKg;
                  const line = bagDraft[sku.id] || {
                    openingKg: 0,
                    producedKg: 0,
                    producedFromProd: false,
                    issuedKg: 0,
                    overrideClosingKg: null,
                  };
                  const closingKg = computeClosing(line);
                  const bagsCount = closingKg / (sku.bagWeightKg || 25);
                  const exceedsAvailable = line.overrideClosingKg !== null;
                  return (
                    <tr key={sku.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 text-sm">
                          {sku.label}
                        </div>
                        <div className="text-[11px] font-light font-mono text-slate-400">
                          {sku.kind === 'mix'
                            ? `Mieszanka ${sku.mixId}`
                            : 'Surowiec'}{' '}
                          · {sku.bagWeightKg} kg/worek
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <NumericStepperInput
                          value={kgToUnit(line.openingKg, displayUnit)}
                          step={stepVal}
                          precision={displayUnit === 't' ? 3 : 0}
                          disabled={readOnly}
                          ariaLabel={`Stan początkowy ${sku.label}`}
                          inputClassName="w-24"
                          onChange={(val) =>
                            updateBagLine(sku.id, (cur) => ({
                              ...cur,
                              openingKg: unitToKg(val, displayUnit),
                              overrideClosingKg: null,
                            }))
                          }
                        />
                        <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5 pr-1">
                          {formatAltWeight(line.openingKg, displayUnit)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <NumericStepperInput
                          value={kgToUnit(line.producedKg, displayUnit)}
                          step={stepVal}
                          precision={displayUnit === 't' ? 3 : 0}
                          disabled={readOnly}
                          ariaLabel={`Wyprodukowane worki ${sku.label}`}
                          className={
                            line.producedFromProd
                              ? 'border-emerald-300 bg-emerald-50/40'
                              : ''
                          }
                          inputClassName="w-24 text-emerald-800 font-medium"
                          onChange={(val) =>
                            updateBagLine(sku.id, (cur) => ({
                              ...cur,
                              producedKg: unitToKg(val, displayUnit),
                              producedFromProd: false,
                              overrideClosingKg: null,
                            }))
                          }
                        />
                        <div className="text-[10px] font-light font-mono mt-0.5 pr-1">
                          <span className="text-slate-400">
                            {formatAltWeight(line.producedKg, displayUnit)}
                          </span>
                          {line.producedFromProd && (
                            <span className="text-emerald-700 font-normal ml-1">
                              · z Produkcji
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <NumericStepperInput
                          value={kgToUnit(line.issuedKg, displayUnit)}
                          step={stepVal}
                          precision={displayUnit === 't' ? 3 : 0}
                          disabled={readOnly}
                          ariaLabel={`Rozchód ${sku.label}`}
                          className={
                            line.issuedKg > 0
                              ? 'border-amber-300 bg-amber-50/40'
                              : ''
                          }
                          inputClassName={`w-24 ${
                            line.issuedKg > 0
                              ? 'text-amber-900 font-semibold'
                              : ''
                          }`}
                          onChange={(val) =>
                            updateBagLine(sku.id, (cur) => ({
                              ...cur,
                              issuedKg: unitToKg(val, displayUnit),
                              overrideClosingKg: null,
                            }))
                          }
                        />
                        <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5 pr-1">
                          {formatAltWeight(line.issuedKg, displayUnit)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <NumericStepperInput
                          value={kgToUnit(closingKg, displayUnit)}
                          step={stepVal}
                          precision={displayUnit === 't' ? 3 : 0}
                          disabled={readOnly}
                          ariaLabel={`Stan końcowy ${sku.label}`}
                          inputClassName="w-24 font-semibold text-slate-900"
                          onChange={(val) =>
                            updateBagLine(sku.id, (cur) =>
                              applyClosingEdit(cur, unitToKg(val, displayUnit))
                            )
                          }
                        />
                        <div
                          className={`text-[10px] font-light mt-0.5 pr-1 ${
                            exceedsAvailable
                              ? 'text-amber-700 font-normal'
                              : 'text-slate-400'
                          }`}
                        >
                          {exceedsAvailable
                            ? 'powyżej pocz.+wyprod.'
                            : formatAltWeight(closingKg, displayUnit)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatUnitValue(closingKg, displayUnit)}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(
                            closingKg,
                            displayUnit,
                            `${formatDec(bagsCount)} work.`
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 font-mono tabular-nums">
                  <td className="py-2.5 px-3 font-sans">SUMA WORKI</td>
                  <td className="py-2.5 px-3 text-right">
                    {formatUnitValue(summary.bagOpeningKg, displayUnit)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-700">
                    {formatUnitValue(summary.bagProducedKg, displayUnit, {
                      signed: true,
                    })}
                  </td>
                  <td className="py-2.5 px-3 text-right text-amber-800">
                    {summary.bagIssuedKg > 0 ? '−' : ''}
                    {formatUnitValue(summary.bagIssuedKg, displayUnit)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatUnitValue(summary.bagClosingKg, displayUnit)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-light text-slate-500">
                    {formatAltWeight(summary.bagClosingKg, displayUnit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Note + Save bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <input
          type="text"
          value={note}
          disabled={readOnly}
          onChange={(e) => {
            setNote(e.target.value);
            setDirty(true);
          }}
          placeholder="Notatka do zmiany (np. wysyłki do odbiorców, rozchód dnia, korekta)…"
          className="flex-1 px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-md focus:bg-white"
        />
        {!readOnly && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Zapisz dzień {formatShortDatePl(selectedDate)}
          </button>
        )}
      </div>

      {/* Saved History */}
      {sortedHistory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              Historia zapisanych stanów końcowych ({sortedHistory.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                  <th className="py-2 px-3">Data</th>
                  <th className="py-2 px-3 text-right">
                    Wyprodukowano [{displayUnit}]
                  </th>
                  <th className="py-2 px-3 text-right">
                    Rozchód [{displayUnit}]
                  </th>
                  <th className="py-2 px-3 text-right">
                    Baxy końc. [{displayUnit}]
                  </th>
                  <th className="py-2 px-3 text-right">
                    Worki końc. [{displayUnit}]
                  </th>
                  <th className="py-2 px-3 text-right">
                    Razem końc. [{displayUnit}]
                  </th>
                  <th className="py-2 px-3">Notatka</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sortedHistory.map((h) => {
                  const baxCloseKg = Object.values(h.baxLines).reduce(
                    (s, l) => s + l.closingKg,
                    0
                  );
                  const bagCloseKg = Object.values(h.bagLines).reduce(
                    (s, l) => s + l.closingKg,
                    0
                  );
                  const prodDayKg =
                    Object.values(h.baxLines).reduce(
                      (s, l) => s + l.producedKg,
                      0
                    ) +
                    Object.values(h.bagLines).reduce(
                      (s, l) => s + l.producedKg,
                      0
                    );
                  const issuedDayKg =
                    Object.values(h.baxLines).reduce(
                      (s, l) => s + l.issuedKg,
                      0
                    ) +
                    Object.values(h.bagLines).reduce(
                      (s, l) => s + l.issuedKg,
                      0
                    );
                  return (
                    <tr
                      key={h.dateId}
                      onClick={() => setSelectedDate(h.dateId)}
                      className={`hover:bg-slate-50 cursor-pointer ${
                        h.dateId === selectedDate ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <td className="py-2 px-3 font-mono font-medium text-slate-900">
                        {formatShortDatePl(h.dateId)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                        {formatUnitValue(prodDayKg, displayUnit, {
                          signed: true,
                        })}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-800 font-medium">
                        {issuedDayKg > 0 ? '−' : ''}
                        {formatUnitValue(issuedDayKg, displayUnit)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {formatUnitValue(baxCloseKg, displayUnit)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {formatUnitValue(bagCloseKg, displayUnit)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        <div>
                          {formatUnitValue(baxCloseKg + bagCloseKg, displayUnit)}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(baxCloseKg + bagCloseKg, displayUnit)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-500">
                        {h.note || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
