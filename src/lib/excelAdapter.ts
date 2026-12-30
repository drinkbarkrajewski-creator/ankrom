import * as XLSX from 'xlsx';
import type {
  BagSkuId,
  IngredientId,
  IngredientRequirementRow,
  InventoryDayDoc,
  InventoryItemId,
  MixForecastRow,
  MixId,
  ProductionDayDoc,
  RecipeDoc,
} from '../types';
import {
  BAG_SKU_LIST,
  createEmptyInventoryItems,
  EMPTY_BAG_PRODUCTION,
  EMPTY_BAX_PRODUCTION,
  INGREDIENT_LIST,
  INVENTORY_ITEM_LIST,
  MIX_IDS,
} from './constants';
import {
  computeRecipeWeight,
  computeTable3Consumption,
  formatShortDatePl,
} from './forecastEngine';

function normalizeHeader(input: unknown): string {
  return String(input ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function parseExcelDate(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(
        parsed.d
      ).padStart(2, '0')}`;
    }
  }
  const str = String(val).trim();
  // YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  // DD.MM.YYYY or DD/MM/YYYY
  const plMatch = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (plMatch) {
    return `${plMatch[3]}-${plMatch[2].padStart(2, '0')}-${plMatch[1].padStart(2, '0')}`;
  }
  return null;
}

function parseNum(val: unknown): number {
  if (typeof val === 'number' && !Number.isNaN(val)) return Math.max(0, val);
  const s = String(val ?? '')
    .replace(/\s/g, '')
    .replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function exportWorkbookXlsx(params: {
  weekId: string;
  monthKey: string;
  mixRows: MixForecastRow[];
  ingredientRequirements: IngredientRequirementRow[];
  recipes: RecipeDoc[];
  productionDays: ProductionDayDoc[];
  latestInventory: InventoryDayDoc | null;
  includeKj: boolean;
  includeBagsInTable3: boolean;
}): void {
  const wb = XLSX.utils.book_new();

  // 1. Prognoza tygodniowa
  const forecastHeader = [
    'Mieszanka',
    'Pozycja magazyn (Tabela 5)',
    'Waga baxu [kg]',
    'Śr. popyt tyg. Tabela 2 [bax]',
    'Śr. popyt tyg. worki [bax]',
    'Śr. popyt łączny [bax/tyg.]',
    'Stan magazyn [bax]',
    'Stan magazyn [kg]',
    'Próg min. [bax]',
    'Sugestia systemu [bax]',
    'Korekta ręczna [bax]',
    'Plan finalny [bax]',
    'Plan finalny [kg]',
    'Priorytet',
    'Uzasadnienie',
    'Notatka planisty',
  ];
  const forecastData = params.mixRows.map((r) => [
    r.mixId,
    r.inventoryLabel,
    r.baxWeightKg,
    Number(r.avgWeeklyBaxFromTable2.toFixed(2)),
    Number(r.avgWeeklyBaxFromBags.toFixed(2)),
    Number(r.avgWeeklyDemandBax.toFixed(2)),
    Number(r.currentStockBax.toFixed(2)),
    Math.round(r.currentStockKg),
    r.minStockBax,
    r.systemRecommendedBax,
    r.manualOverrideBax ?? '',
    r.finalPlannedBax,
    r.finalPlannedKg,
    r.priority,
    r.reason,
    r.overrideNote,
  ]);
  const wsForecast = XLSX.utils.aoa_to_sheet([
    [`PaszPlan — Prognoza produkcji na tydzień ${params.weekId}`],
    [],
    forecastHeader,
    ...forecastData,
    [],
    ['Bilans zapotrzebowania na surowce'],
    ['Składnik', 'Wymagane [kg]', 'Stan magazyn [kg]', 'Różnica [kg]', 'Status'],
    ...params.ingredientRequirements.map((i) => [
      i.label,
      i.requiredKg,
      i.currentStockKg ?? 'brak ewidencji',
      i.deltaKg ?? '',
      i.status,
    ]),
  ]);
  XLSX.utils.book_append_sheet(wb, wsForecast, 'Prognoza_Tygodniowa');

  // 2. Tabela 1 - Receptury
  const t1Rows = INGREDIENT_LIST.map((ing) => [
    ing.label,
    ...MIX_IDS.map((m) => {
      const r = params.recipes.find((x) => x.mixId === m);
      return r ? r.ingredients[ing.id] || 0 : 0;
    }),
  ]);
  t1Rows.push([
    'SUMA',
    ...MIX_IDS.map((m) => {
      const r = params.recipes.find((x) => x.mixId === m);
      return r ? computeRecipeWeight(r) : 0;
    }),
  ]);
  const wsT1 = XLSX.utils.aoa_to_sheet([
    ['Składnik', ...MIX_IDS],
    ...t1Rows,
  ]);
  XLSX.utils.book_append_sheet(wb, wsT1, 'Tabela1_Receptury');

  // 3. Tabela 2 - Baxy
  const sortedProd = [...params.productionDays].sort((a, b) =>
    a.dateId.localeCompare(b.dateId)
  );
  const t2Header = ['Data', ...MIX_IDS, 'Suma dnia [bax]'];
  const t2Rows = sortedProd.map((d) => {
    const vals = MIX_IDS.map((m) => d.baxProduction[m] || 0);
    return [formatShortDatePl(d.dateId), ...vals, vals.reduce((a, b) => a + b, 0)];
  });
  const wsT2 = XLSX.utils.aoa_to_sheet([t2Header, ...t2Rows]);
  XLSX.utils.book_append_sheet(wb, wsT2, 'Tabela2_Baxy');

  // 4. Tabela 3 - Zużycie (dla aktywnego miesiąca)
  const monthDays = sortedProd.filter((d) => d.monthKey === params.monthKey);
  const t3 = computeTable3Consumption(
    monthDays,
    params.recipes,
    params.includeBagsInTable3
  );
  const wsT3 = XLSX.utils.aoa_to_sheet([
    [
      'Składnik',
      'Zużycie baxy [kg]',
      'Worki jednoskładnikowe [kg]',
      'Worki mieszankowe [kg]',
      'Suma [kg]',
    ],
    ...t3.map((r) => [
      r.label,
      r.fromBaxKg,
      r.fromBagsDirectKg,
      r.fromBagsMixKg,
      r.totalKg,
    ]),
  ]);
  XLSX.utils.book_append_sheet(wb, wsT3, 'Tabela3_Zuzycie');

  // 5. Tabela 4 - Worki
  const t4Header = ['Data', ...BAG_SKU_LIST.map((s) => s.label), 'Suma dnia [kg]'];
  const t4Rows = sortedProd.map((d) => {
    const vals = BAG_SKU_LIST.map((s) => d.bagProductionKg[s.id] || 0);
    return [formatShortDatePl(d.dateId), ...vals, vals.reduce((a, b) => a + b, 0)];
  });
  const wsT4 = XLSX.utils.aoa_to_sheet([t4Header, ...t4Rows]);
  XLSX.utils.book_append_sheet(wb, wsT4, 'Tabela4_Worki');

  // 6. Tabela 5 - Magazyn
  const invItems = INVENTORY_ITEM_LIST.filter(
    (item) => !item.optional || params.includeKj
  );
  const wsT5 = XLSX.utils.aoa_to_sheet([
    [`Data inwentaryzacji: ${params.latestInventory ? formatShortDatePl(params.latestInventory.dateId) : 'brak'}`],
    ['LP', 'Rodzaj produktu', 'PALETY [KG]', 'BAXY [KG]', 'BAXY [SZT.]'],
    ...invItems.map((item) => {
      const entry = params.latestInventory?.items[item.id];
      return [
        item.lp,
        item.label,
        entry?.paletyKg || 0,
        entry?.baxyKg || 0,
        entry?.baxySzt || 0,
      ];
    }),
  ]);
  XLSX.utils.book_append_sheet(wb, wsT5, 'Tabela5_Magazyn');

  XLSX.writeFile(wb, `PaszPlan_${params.weekId}.xlsx`);
}

export function exportForecastCsv(
  weekId: string,
  mixRows: MixForecastRow[]
): void {
  const header = [
    'Mieszanka',
    'Śr. popyt [bax/tyg.]',
    'Stan [bax]',
    'Próg min. [bax]',
    'Sugestia systemu [bax]',
    'Korekta ręczna [bax]',
    'Plan finalny [bax]',
    'Plan finalny [kg]',
    'Priorytet',
    'Uzasadnienie',
  ];
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    header.map(escape).join(';'),
    ...mixRows.map((r) =>
      [
        r.mixId,
        r.avgWeeklyDemandBax.toFixed(2).replace('.', ','),
        r.currentStockBax.toFixed(2).replace('.', ','),
        r.minStockBax,
        r.systemRecommendedBax,
        r.manualOverrideBax ?? '',
        r.finalPlannedBax,
        r.finalPlannedKg,
        r.priority,
        r.reason,
      ]
        .map(escape)
        .join(';')
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PaszPlan_Prognoza_${weekId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export interface ParsedExcelImport {
  fileName: string;
  sheetNames: string[];
  detectedRecipes: RecipeDoc[];
  detectedProductionDays: ProductionDayDoc[];
  detectedInventory: InventoryDayDoc | null;
  warnings: string[];
}

export async function parseExcelImportFile(
  file: File,
  existingRecipes: RecipeDoc[]
): Promise<ParsedExcelImport> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const warnings: string[] = [];
  const detectedRecipes: RecipeDoc[] = [];
  const productionMap = new Map<string, ProductionDayDoc>();
  let detectedInventory: InventoryDayDoc | null = null;

  const ensureDay = (dateId: string): ProductionDayDoc => {
    let day = productionMap.get(dateId);
    if (!day) {
      day = {
        dateId,
        monthKey: dateId.slice(0, 7),
        baxProduction: { ...EMPTY_BAX_PRODUCTION },
        bagProductionKg: { ...EMPTY_BAG_PRODUCTION },
        note: '',
      };
      productionMap.set(dateId, day);
    }
    return day;
  };

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
    });
    if (!rows.length) continue;

    // 1. Check if sheet looks like Tabela 1 (recipes)
    const recipeHeaderIdx = rows.findIndex((r) => {
      const norm = r.map(normalizeHeader);
      return (
        norm.some((c) => c === 'skladnik') &&
        norm.some((c) => c === 'mzkrq' || c === 'mzkrg')
      );
    });
    if (recipeHeaderIdx >= 0) {
      const header = rows[recipeHeaderIdx].map(normalizeHeader);
      const mixColMap: Partial<Record<MixId, number>> = {};
      for (const mixId of MIX_IDS) {
        const idx = header.indexOf(normalizeHeader(mixId));
        if (idx >= 0) mixColMap[mixId] = idx;
      }
      const nextRecipes: RecipeDoc[] = existingRecipes.map((r) => ({
        ...r,
        ingredients: { ...r.ingredients },
      }));

      for (let i = recipeHeaderIdx + 1; i < rows.length; i++) {
        const row = rows[i];
        const ingName = normalizeHeader(row[0]);
        if (!ingName || ingName === 'suma') continue;
        const ingMeta = INGREDIENT_LIST.find(
          (x) => normalizeHeader(x.label) === ingName
        );
        if (!ingMeta) continue;
        for (const mixId of MIX_IDS) {
          const colIdx = mixColMap[mixId];
          if (colIdx === undefined) continue;
          const target = nextRecipes.find((r) => r.mixId === mixId);
          if (target) target.ingredients[ingMeta.id as IngredientId] = parseNum(row[colIdx]);
        }
      }
      nextRecipes.forEach((r) => {
        r.baxWeightKg = computeRecipeWeight(r) || r.baxWeightKg;
      });
      detectedRecipes.push(...nextRecipes);
      continue;
    }

    // 2. Check if sheet looks like Tabela 2 (baxes) or Tabela 4 (bags)
    const prodHeaderIdx = rows.findIndex((r) => {
      const norm = r.map(normalizeHeader);
      const hasMix =
        norm.includes('mzkrq') || norm.includes('mzkrg') || norm.includes('pkpj');
      const hasBags = norm.some(
        (c) =>
          c.includes('pszenica30') ||
          c.includes('mieszmzkr') ||
          c.includes('pszenzyto30')
      );
      return hasMix || hasBags;
    });

    if (prodHeaderIdx >= 0) {
      const header = rows[prodHeaderIdx].map(normalizeHeader);
      const dateCol = Math.max(
        0,
        header.findIndex(
          (c) =>
            c.includes('data') ||
            c === 'maj' ||
            c === 'styczen' ||
            c === 'luty' ||
            c === 'marzec' ||
            c === 'kwiecien' ||
            c === 'czerwiec' ||
            c === 'lipiec' ||
            c === 'sierpien' ||
            c === 'wrzesien' ||
            c === 'pazdziernik' ||
            c === 'listopad' ||
            c === 'grudzien'
        )
      );

      for (let i = prodHeaderIdx + 1; i < rows.length; i++) {
        const row = rows[i];
        const firstLabel = normalizeHeader(row[dateCol]);
        if (firstLabel === 'suma') continue;
        const dateId = parseExcelDate(row[dateCol]);
        if (!dateId) continue;

        let hasAny = false;
        const day = ensureDay(dateId);

        for (const mixId of MIX_IDS) {
          const idx = header.indexOf(normalizeHeader(mixId));
          if (idx >= 0) {
            const v = parseNum(row[idx]);
            day.baxProduction[mixId] = v;
            if (v > 0) hasAny = true;
          }
        }

        for (const sku of BAG_SKU_LIST) {
          const skuNorm = normalizeHeader(sku.label);
          const idx = header.findIndex(
            (h) => h === skuNorm || (skuNorm.length > 8 && h.includes(skuNorm.slice(0, 8)))
          );
          if (idx >= 0) {
            const v = parseNum(row[idx]);
            day.bagProductionKg[sku.id as BagSkuId] = v;
            if (v > 0) hasAny = true;
          }
        }

        if (!hasAny) {
          // Keep existing entries if already populated from another sheet
          const total =
            Object.values(day.baxProduction).reduce((a, b) => a + b, 0) +
            Object.values(day.bagProductionKg).reduce((a, b) => a + b, 0);
          if (total === 0) productionMap.delete(dateId);
        }
      }
      continue;
    }

    // 3. Check if sheet looks like Tabela 5 (inventory)
    const invHeaderIdx = rows.findIndex((r) => {
      const norm = r.map(normalizeHeader);
      return (
        norm.some((c) => c.includes('rodzaj')) ||
        norm.some((c) => c.includes('palety'))
      );
    });
    if (invHeaderIdx >= 0) {
      const items = createEmptyInventoryItems();
      let dateId = new Date().toISOString().slice(0, 10);
      // Try finding date in top rows
      for (let i = 0; i < Math.min(4, rows.length); i++) {
        const joined = rows[i].join(' ');
        const m = joined.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
        if (m) {
          dateId = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
          break;
        }
      }

      const header = rows[invHeaderIdx].map(normalizeHeader);
      const nameCol = header.findIndex((c) => c.includes('rodzaj'));
      const palCol = header.findIndex((c) => c.includes('palety'));
      const baxyKgCol = header.findIndex((c) => c.includes('baxykg'));
      const baxySztCol = header.findIndex((c) => c.includes('baxyszt') || c.includes('szt'));

      for (let i = invHeaderIdx + 1; i < rows.length; i++) {
        const row = rows[i];
        const rawName = normalizeHeader(row[nameCol >= 0 ? nameCol : 1]);
        if (!rawName) continue;
        const matched = INVENTORY_ITEM_LIST.find((item) => {
          const itemNorm = normalizeHeader(item.label);
          if (rawName === itemNorm) return true;
          if (item.id === 'kuk_ziar' && rawName.includes('kukziar')) return true;
          if (item.id === 'kuk_km' && rawName.includes('kukkm')) return true;
          if (item.id === 'kuk_kk' && rawName.includes('kukkk')) return true;
          if (item.id === 'mzkr' && (rawName === 'mzkrg' || rawName === 'mzkr')) return true;
          if (item.id === 'mzkq' && (rawName === 'mzkrq' || rawName === 'mzkq')) return true;
          if (item.id === 'mzkrf' && (rawName === 'mzkrf' || rawName === 'mzkr')) return true;
          return false;
        });
        if (!matched) continue;
        const pKg = parseNum(row[palCol >= 0 ? palCol : 2]);
        const bKg = parseNum(row[baxyKgCol >= 0 ? baxyKgCol : 3]);
        const bSzt = parseNum(row[baxySztCol >= 0 ? baxySztCol : 4]);
        items[matched.id as InventoryItemId] = {
          paletyKg: pKg,
          baxyKg: bKg,
          baxySzt: bSzt,
        };
      }

      detectedInventory = {
        dateId,
        items,
        note: `Zaimportowano z pliku ${file.name} (arkusz: ${sheetName}).`,
      };
      continue;
    }

    warnings.push(`Pominięto nierozpoznany arkusz: „${sheetName}”.`);
  }

  if (
    detectedRecipes.length === 0 &&
    productionMap.size === 0 &&
    !detectedInventory
  ) {
    warnings.push(
      'Nie wykryto kolumn odpowiadających Tabelom 1–5. Sprawdź nagłówki w pliku Excel.'
    );
  }

  return {
    fileName: file.name,
    sheetNames: wb.SheetNames,
    detectedRecipes,
    detectedProductionDays: Array.from(productionMap.values()).sort((a, b) =>
      a.dateId.localeCompare(b.dateId)
    ),
    detectedInventory,
    warnings,
  };
}
