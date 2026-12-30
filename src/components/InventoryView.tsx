import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Save } from 'lucide-react';
import type {
  DisplayUnit,
  InventoryDayDoc,
  InventoryItemId,
  RecipeDoc,
} from '../types';
import {
  createEmptyInventoryItems,
  INVENTORY_ITEM_LIST,
} from '../lib/constants';
import {
  computeRecipeWeight,
  formatAltWeight,
  formatDec,
  formatShortDatePl,
  formatUnitValue,
  getInventoryItemTotalKg,
  getRecipeMap,
  getUnitPrecision,
  kgToUnit,
  unitToKg,
} from '../lib/forecastEngine';
import { NumericStepperInput } from './NumericStepperInput';

interface InventoryViewProps {
  displayUnit: DisplayUnit;
  inventoryDays: InventoryDayDoc[];
  recipes: RecipeDoc[];
  includeKjInInventory: boolean;
  readOnly?: boolean;
  saving: boolean;
  onSaveInventory: (inv: InventoryDayDoc) => Promise<void>;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  displayUnit,
  inventoryDays,
  recipes,
  includeKjInInventory,
  readOnly = false,
  saving,
  onSaveInventory,
}) => {
  const recipeMap = useMemo(() => getRecipeMap(recipes), [recipes]);
  const sortedDays = useMemo(
    () => [...inventoryDays].sort((a, b) => b.dateId.localeCompare(a.dateId)),
    [inventoryDays]
  );

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return sortedDays[0]?.dateId || new Date().toISOString().slice(0, 10);
  });

  const [draftItems, setDraftItems] = useState(() => createEmptyInventoryItems());
  const [note, setNote] = useState('');
  const [dirty, setDirty] = useState(false);

  const uPrec = getUnitPrecision(displayUnit);

  useEffect(() => {
    const existing = sortedDays.find((d) => d.dateId === selectedDate);
    if (existing) {
      setDraftItems({
        ...createEmptyInventoryItems(),
        ...existing.items,
      });
      setNote(existing.note || '');
    } else {
      setDraftItems(createEmptyInventoryItems());
      setNote('');
    }
    setDirty(false);
  }, [selectedDate, sortedDays]);

  const previousDay = useMemo(() => {
    return sortedDays.find((d) => d.dateId < selectedDate) || null;
  }, [sortedDays, selectedDate]);

  const visibleItems = useMemo(
    () =>
      INVENTORY_ITEM_LIST.filter(
        (item) => !item.optional || includeKjInInventory
      ),
    [includeKjInInventory]
  );

  const getBaxWeightForItem = (itemId: InventoryItemId): number => {
    const meta = INVENTORY_ITEM_LIST.find((x) => x.id === itemId);
    if (meta?.mixId && recipeMap[meta.mixId]) {
      return (
        computeRecipeWeight(recipeMap[meta.mixId]) ||
        recipeMap[meta.mixId].baxWeightKg
      );
    }
    return 1000;
  };

  const handleCellChange = (
    itemId: InventoryItemId,
    field: 'paletyKg' | 'baxyKg' | 'baxySzt',
    val: number
  ) => {
    const safeVal = Math.max(0, val);
    const weight = getBaxWeightForItem(itemId);

    setDraftItems((prev) => {
      const current = prev[itemId] || { paletyKg: 0, baxyKg: 0, baxySzt: 0 };
      const updated = { ...current, [field]: safeVal };

      if (field === 'baxySzt') {
        updated.baxyKg = Math.round(safeVal * weight);
      } else if (field === 'baxyKg') {
        updated.baxySzt = Number((safeVal / weight).toFixed(2));
      }
      return { ...prev, [itemId]: updated };
    });
    setDirty(true);
  };

  const handleCopyPrevious = () => {
    if (!previousDay) return;
    setDraftItems({
      ...createEmptyInventoryItems(),
      ...previousDay.items,
    });
    setDirty(true);
  };

  const handleSubmit = async () => {
    await onSaveInventory({
      dateId: selectedDate,
      items: draftItems,
      note: note.trim(),
    });
    setDirty(false);
  };

  const totalWarehouseKg = useMemo(
    () =>
      visibleItems.reduce(
        (sum, item) =>
          sum +
          getInventoryItemTotalKg(
            draftItems[item.id],
            getBaxWeightForItem(item.id)
          ),
        0
      ),
    [visibleItems, draftItems, recipeMap]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Magazyn — Tabela 5
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            <span>Stan na dzień: {formatShortDatePl(selectedDate)}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              Łącznie: {formatUnitValue(totalWarehouseKg, displayUnit)}
            </span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span className="font-light text-slate-400">
              {formatAltWeight(totalWarehouseKg, displayUnit)}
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
            aria-label="Data inwentaryzacji"
            className="px-3 py-1.5 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-md"
          />
          {!readOnly && previousDay && (
            <button
              type="button"
              onClick={handleCopyPrevious}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              Kopiuj z {formatShortDatePl(previousDay.dateId)}
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {dirty ? 'Zapisz stan magazynu' : 'Zapisano'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-3 w-12">LP</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Rodzaj produktu</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    PALETY [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    BAXY [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Razem [{displayUnit}]
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">
                    Zmiana [{displayUnit}]
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {visibleItems.map((item) => {
                  const val = draftItems[item.id] || {
                    paletyKg: 0,
                    baxyKg: 0,
                    baxySzt: 0,
                  };
                  const weight = getBaxWeightForItem(item.id);
                  const baxyTotalKg =
                    val.baxyKg > 0 ? val.baxyKg : val.baxySzt * weight;
                  const totalKg = getInventoryItemTotalKg(val, weight);
                  const prevKg = previousDay
                    ? getInventoryItemTotalKg(
                        previousDay.items[item.id],
                        weight
                      )
                    : null;
                  const delta = prevKg !== null ? totalKg - prevKg : null;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-2 px-3 font-mono text-xs text-slate-500">
                        {item.lp}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900">
                          {item.label}
                        </div>
                        <div className="text-[11px] font-light text-slate-400">
                          {item.description}
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <NumericStepperInput
                          value={kgToUnit(val.paletyKg, displayUnit)}
                          step={displayUnit === 't' ? 0.5 : 100}
                          precision={uPrec}
                          disabled={readOnly}
                          ariaLabel={`${item.label} palety`}
                          inputClassName="w-24"
                          onChange={(next) =>
                            handleCellChange(
                              item.id,
                              'paletyKg',
                              unitToKg(next, displayUnit)
                            )
                          }
                        />
                        <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5 pr-1">
                          {formatAltWeight(val.paletyKg, displayUnit)}
                        </div>
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <NumericStepperInput
                          value={kgToUnit(baxyTotalKg, displayUnit)}
                          step={
                            displayUnit === 't'
                              ? Number((weight / 1000).toFixed(2))
                              : weight
                          }
                          precision={uPrec}
                          disabled={readOnly}
                          ariaLabel={`${item.label} baxy`}
                          inputClassName="w-24"
                          onChange={(next) =>
                            handleCellChange(
                              item.id,
                              'baxyKg',
                              unitToKg(next, displayUnit)
                            )
                          }
                        />
                        <div className="text-[10px] font-light font-mono text-slate-400 mt-0.5 pr-1">
                          {formatAltWeight(
                            baxyTotalKg,
                            displayUnit,
                            item.kind === 'mix'
                              ? `${formatDec(baxyTotalKg / weight)} bax`
                              : undefined
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatUnitValue(totalKg, displayUnit)}
                        </div>
                        <div className="text-[10px] font-light text-slate-400">
                          {formatAltWeight(totalKg, displayUnit)}
                        </div>
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap ${
                          delta === null || delta === 0
                            ? 'text-slate-400'
                            : delta > 0
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {delta === null
                          ? '—'
                          : delta === 0
                          ? `0 ${displayUnit}`
                          : formatUnitValue(delta, displayUnit, {
                              signed: true,
                            })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Notatka magazyniera (np. dostawa rzepaku, różnice inwentaryzacyjne)
            </label>
            <input
              type="text"
              disabled={readOnly}
              value={note}
              onChange={(e) => {
                setNote(e.target.value.slice(0, 300));
                setDirty(true);
              }}
              placeholder={
                readOnly
                  ? 'Brak notatki.'
                  : 'Opcjonalny komentarz do stanu na koniec dnia…'
              }
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md disabled:opacity-75 disabled:cursor-default"
            />
          </div>
        </div>

        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Historia zapisanych dni
            </h2>
          </div>
          {sortedDays.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">
              Brak zapisanych stanów magazynowych.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 max-h-[520px] overflow-y-auto">
              {sortedDays.map((d) => {
                const active = d.dateId === selectedDate;
                const sumKg = visibleItems.reduce(
                  (s, item) =>
                    s +
                    getInventoryItemTotalKg(
                      d.items[item.id],
                      getBaxWeightForItem(item.id)
                    ),
                  0
                );
                return (
                  <li key={d.dateId}>
                    <button
                      type="button"
                      onClick={() => setSelectedDate(d.dateId)}
                      className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                        active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-xs font-medium ${
                            active ? 'text-emerald-900' : 'text-slate-900'
                          }`}
                        >
                          {formatShortDatePl(d.dateId)}
                        </span>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs text-slate-700">
                            {formatUnitValue(sumKg, displayUnit)}
                          </div>
                          <div className="text-[10px] font-light text-slate-400">
                            {formatAltWeight(sumKg, displayUnit)}
                          </div>
                        </div>
                      </div>
                      {d.note && (
                        <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">
                          {d.note}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
