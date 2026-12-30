import type {
  BagSkuId,
  InventoryDayDoc,
  ProductionDayDoc,
  RecipeDoc,
  WorkspaceSettings,
} from '../types';
import {
  createEmptyInventoryItems,
  EMPTY_BAG_PRODUCTION,
  EMPTY_BAX_PRODUCTION,
  WORKSPACE_ID,
} from './constants';

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  name: 'Wytwórnia Pasz — Zakład Główny',
  ownerId: 'local-owner',
  includeKjInInventory: false,
  defaultWindowWeeks: 4,
  defaultBufferPercent: 15,
  defaultIncludeBagMixes: true,
};

/**
 * Tabela 1: dokładne receptury przepisane ze zrzutu specyfikacji (kg / 1 bax).
 */
export const DEFAULT_RECIPES: RecipeDoc[] = [
  {
    mixId: 'MZKR-Q',
    label: 'MZKR-Q',
    baxWeightKg: 1301,
    minStockBax: 2,
    sortOrder: 1,
    ingredients: {
      aminotek_45: 0,
      rzepak: 0,
      kukurydza: 275,
      kukurydza_kiszona: 0,
      jeczmien: 240,
      pszenzyto: 520,
      wyslodki: 0,
      pszenica: 115,
      otreby_pszenne: 125,
      kukurydza_kruszona: 0,
      bufor_wrc: 0,
      kreda: 13,
      sol: 13,
    },
  },
  {
    mixId: 'MZKR-F',
    label: 'MZKR-F',
    baxWeightKg: 1301,
    minStockBax: 1,
    sortOrder: 2,
    ingredients: {
      aminotek_45: 0,
      rzepak: 150,
      kukurydza: 380,
      kukurydza_kiszona: 0,
      jeczmien: 130,
      pszenzyto: 370,
      wyslodki: 150,
      pszenica: 0,
      otreby_pszenne: 75,
      kukurydza_kruszona: 0,
      bufor_wrc: 20,
      kreda: 13,
      sol: 13,
    },
  },
  {
    mixId: 'MZKR-G',
    label: 'MZKR-G',
    baxWeightKg: 1301,
    minStockBax: 4,
    sortOrder: 3,
    ingredients: {
      aminotek_45: 65,
      rzepak: 200,
      kukurydza: 250,
      kukurydza_kiszona: 100,
      jeczmien: 200,
      pszenzyto: 260,
      wyslodki: 100,
      pszenica: 0,
      otreby_pszenne: 100,
      kukurydza_kruszona: 0,
      bufor_wrc: 0,
      kreda: 13,
      sol: 13,
    },
  },
  {
    mixId: 'PKPJ',
    label: 'PKPJ',
    baxWeightKg: 1300,
    minStockBax: 2,
    sortOrder: 4,
    ingredients: {
      aminotek_45: 0,
      rzepak: 0,
      kukurydza: 0,
      kukurydza_kiszona: 0,
      jeczmien: 325,
      pszenzyto: 325,
      wyslodki: 0,
      pszenica: 325,
      otreby_pszenne: 0,
      kukurydza_kruszona: 325,
      bufor_wrc: 0,
      kreda: 0,
      sol: 0,
    },
  },
  {
    mixId: 'PK',
    label: 'PK',
    baxWeightKg: 1300,
    minStockBax: 2,
    sortOrder: 5,
    ingredients: {
      aminotek_45: 0,
      rzepak: 0,
      kukurydza: 650,
      kukurydza_kiszona: 0,
      jeczmien: 0,
      pszenzyto: 0,
      wyslodki: 0,
      pszenica: 650,
      otreby_pszenne: 0,
      kukurydza_kruszona: 0,
      bufor_wrc: 0,
      kreda: 0,
      sol: 0,
    },
  },
  {
    mixId: 'KJ',
    label: 'KJ',
    baxWeightKg: 1300,
    minStockBax: 1,
    sortOrder: 6,
    ingredients: {
      aminotek_45: 0,
      rzepak: 0,
      kukurydza: 650,
      kukurydza_kiszona: 0,
      jeczmien: 650,
      pszenzyto: 0,
      wyslodki: 0,
      pszenica: 0,
      otreby_pszenne: 0,
      kukurydza_kruszona: 0,
      bufor_wrc: 0,
      kreda: 0,
      sol: 0,
    },
  },
];

function buildDay(
  dateId: string,
  bax: Partial<Record<'MZKR-Q' | 'MZKR-F' | 'MZKR-G' | 'PKPJ' | 'PK' | 'KJ', number>>,
  bags: Partial<Record<BagSkuId, number>>,
  note = ''
): ProductionDayDoc {
  const baxProduction: Record<string, number> = { ...EMPTY_BAX_PRODUCTION };
  for (const [k, v] of Object.entries(bax)) {
    if (typeof v === 'number') baxProduction[k] = v;
  }
  const bagProductionKg: Record<string, number> = { ...EMPTY_BAG_PRODUCTION };
  for (const [k, v] of Object.entries(bags)) {
    if (typeof v === 'number') bagProductionKg[k] = v;
  }
  return {
    dateId,
    monthKey: dateId.slice(0, 7),
    baxProduction,
    bagProductionKg,
    note,
  };
}

/**
 * Zestaw referencyjny Maj 2026 — dokładne wartości z Tabeli 2 i Tabeli 4.
 */
export function buildMay2026SampleProduction(): ProductionDayDoc[] {
  const days: ProductionDayDoc[] = [];
  const baxByDay: Record<string, Partial<Record<'MZKR-Q' | 'MZKR-F' | 'MZKR-G' | 'PKPJ' | 'PK' | 'KJ', number>>> = {
    '2026-05-07': { 'MZKR-G': 2 },
    '2026-05-08': { 'MZKR-Q': 2, 'MZKR-G': 4 },
    '2026-05-11': { PKPJ: 2 },
    '2026-05-12': { KJ: 2 },
    '2026-05-13': { 'MZKR-Q': 4, 'MZKR-G': 1 },
    '2026-05-16': { 'MZKR-G': 3 },
    '2026-05-18': { 'MZKR-G': 2 },
    '2026-05-19': { 'MZKR-F': 3 },
    '2026-05-20': { PKPJ: 2, PK: 4 },
    '2026-05-25': { 'MZKR-G': 1 },
    '2026-05-28': { 'MZKR-G': 3 },
    '2026-05-29': { 'MZKR-G': 2 },
  };

  const bagsByDay: Record<string, Partial<Record<BagSkuId, number>>> = {
    '2026-05-02': {
      sruta_rzepakowa_25: 775,
      kukurydza_kruszona_25: 650,
      miesz_mzkr_25: 1250,
      miesz_pk_25: 1775,
    },
    '2026-05-06': {
      pszenica_30: 930,
      pszenzyto_30: 510,
      jeczmien_30: 1350,
      miesz_mzkr_25: 750,
    },
    '2026-05-08': {
      miesz_mzkr_25: 1625,
    },
    '2026-05-11': {
      miesz_pkpj_25: 2575,
    },
    '2026-05-12': {
      pszenica_30: 1350,
      pszenzyto_30: 1200,
      miesz_mzkq_20: 540,
    },
    '2026-05-14': {
      kukurydza_mielona_25: 1075,
      miesz_mzkr_25: 1175,
      miesz_pk_25: 850,
    },
    '2026-05-15': {
      pszenzyto_30: 1230,
    },
    '2026-05-16': {
      sruta_rzepakowa_25: 700,
      kukurydza_kruszona_25: 450,
      miesz_mzkr_25: 1000,
    },
    '2026-05-18': {
      sruta_rzepakowa_25: 700,
    },
    '2026-05-20': {
      miesz_mzkr_25: 1225,
      miesz_pkpj_25: 1625,
      miesz_pk_25: 750,
    },
    '2026-05-21': {
      kukurydza_kruszona_25: 500,
      miesz_mzkr_25: 875,
      miesz_pk_25: 1050,
      miesz_mzkq_20: 940,
    },
    '2026-05-22': {
      kukurydza_kruszona_25: 925,
    },
    '2026-05-29': {
      miesz_mzkr_25: 875,
      miesz_pk_25: 1000,
    },
    '2026-05-30': {
      sruta_rzepakowa_25: 725,
    },
  };

  for (let d = 1; d <= 31; d++) {
    const dayStr = String(d).padStart(2, '0');
    const dateId = `2026-05-${dayStr}`;
    const bax = baxByDay[dateId];
    const bags = bagsByDay[dateId];
    if (bax || bags) {
      days.push(buildDay(dateId, bax || {}, bags || {}));
    }
  }
  return days;
}

/**
 * Przykładowy stan magazynowy (Tabela 5) na koniec maja 2026 do natychmiastowego testu prognozy.
 */
export function buildMay2026SampleInventory(): InventoryDayDoc {
  const items = createEmptyInventoryItems();
  items.pszenica = { paletyKg: 1800, baxyKg: 2600, baxySzt: 2 };
  items.kuk_ziar = { paletyKg: 1500, baxyKg: 3900, baxySzt: 3 };
  items.pszenzyto = { paletyKg: 900, baxyKg: 1300, baxySzt: 1 };
  items.jeczmien = { paletyKg: 1200, baxyKg: 2600, baxySzt: 2 };
  items.rzepak = { paletyKg: 1000, baxyKg: 1300, baxySzt: 1 };
  items.kuk_km = { paletyKg: 800, baxyKg: 0, baxySzt: 0 };
  items.kuk_kk = { paletyKg: 1100, baxyKg: 1300, baxySzt: 1 };
  items.mzkr = { paletyKg: 0, baxyKg: 2602, baxySzt: 2 };
  items.pkpj = { paletyKg: 0, baxyKg: 1300, baxySzt: 1 };
  items.pk = { paletyKg: 0, baxyKg: 3900, baxySzt: 3 };
  items.mzkq = { paletyKg: 0, baxyKg: 1301, baxySzt: 1 };
  items.mzkrf = { paletyKg: 0, baxyKg: 0, baxySzt: 0 };
  items.kj = { paletyKg: 0, baxyKg: 1300, baxySzt: 1 };

  return {
    dateId: '2026-05-31',
    items,
    note: 'Przykładowy stan początkowy na koniec maja 2026 (dane poglądowe do testu prognozy).',
  };
}

export const SAMPLE_WORKSPACE_REF = WORKSPACE_ID;
