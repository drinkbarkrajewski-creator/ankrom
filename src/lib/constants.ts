import type {
  BagSkuId,
  IngredientId,
  InventoryItemId,
  MixId,
} from '../types';

export const WORKSPACE_ID = 'paszplan-main';

export const MIX_IDS: MixId[] = [
  'MZKR-Q',
  'MZKR-F',
  'MZKR-G',
  'PKPJ',
  'PK',
  'KJ',
];

export const INGREDIENT_LIST: { id: IngredientId; label: string }[] = [
  { id: 'aminotek_45', label: 'Aminotek 45' },
  { id: 'rzepak', label: 'rzepak' },
  { id: 'kukurydza', label: 'kukurydza' },
  { id: 'kukurydza_kiszona', label: 'kukurydza kiszona' },
  { id: 'jeczmien', label: 'jęczmień' },
  { id: 'pszenzyto', label: 'pszenżyto' },
  { id: 'wyslodki', label: 'wysłodki' },
  { id: 'pszenica', label: 'pszenica' },
  { id: 'otreby_pszenne', label: 'otręby pszenne' },
  { id: 'kukurydza_kruszona', label: 'kukurydza kruszona' },
  { id: 'bufor_wrc', label: 'bufor WRC' },
  { id: 'kreda', label: 'kreda' },
  { id: 'sol', label: 'sól' },
];

export interface BagSkuMeta {
  id: BagSkuId;
  label: string;
  bagWeightKg: number;
  kind: 'ingredient' | 'mix';
  ingredientId?: IngredientId;
  mixId?: MixId;
}

export const BAG_SKU_LIST: BagSkuMeta[] = [
  {
    id: 'pszenica_30',
    label: 'Pszenica 30KG',
    bagWeightKg: 30,
    kind: 'ingredient',
    ingredientId: 'pszenica',
  },
  {
    id: 'kukurydza_ziarno_30',
    label: 'Kukurydza ziarno 30KG',
    bagWeightKg: 30,
    kind: 'ingredient',
    ingredientId: 'kukurydza',
  },
  {
    id: 'pszenzyto_30',
    label: 'Pszenżyto 30KG',
    bagWeightKg: 30,
    kind: 'ingredient',
    ingredientId: 'pszenzyto',
  },
  {
    id: 'jeczmien_30',
    label: 'Jęczmień 30KG',
    bagWeightKg: 30,
    kind: 'ingredient',
    ingredientId: 'jeczmien',
  },
  {
    id: 'sruta_rzepakowa_25',
    label: 'Śruta rzepakowa 25KG',
    bagWeightKg: 25,
    kind: 'ingredient',
    ingredientId: 'rzepak',
  },
  {
    id: 'kukurydza_mielona_25',
    label: 'Kukurydza mielona 25KG',
    bagWeightKg: 25,
    kind: 'ingredient',
    ingredientId: 'kukurydza',
  },
  {
    id: 'kukurydza_kruszona_25',
    label: 'Kukurydza kruszona 25KG',
    bagWeightKg: 25,
    kind: 'ingredient',
    ingredientId: 'kukurydza_kruszona',
  },
  {
    id: 'miesz_mzkr_25',
    label: 'Miesz-MZKR 25KG',
    bagWeightKg: 25,
    kind: 'mix',
    mixId: 'MZKR-G',
  },
  {
    id: 'miesz_pkpj_25',
    label: 'Miesz-PKPJ 25KG',
    bagWeightKg: 25,
    kind: 'mix',
    mixId: 'PKPJ',
  },
  {
    id: 'miesz_pk_25',
    label: 'Miesz-PK 25KG',
    bagWeightKg: 25,
    kind: 'mix',
    mixId: 'PK',
  },
  {
    id: 'miesz_mzkq_20',
    label: 'Miesz-MZKQ 20KG',
    bagWeightKg: 20,
    kind: 'mix',
    mixId: 'MZKR-Q',
  },
];

export interface InventoryItemMeta {
  id: InventoryItemId;
  lp: number;
  label: string;
  description: string;
  kind: 'ingredient' | 'mix';
  ingredientId?: IngredientId;
  mixId?: MixId;
  optional?: boolean;
}

export const INVENTORY_ITEM_LIST: InventoryItemMeta[] = [
  {
    id: 'pszenica',
    lp: 1,
    label: 'pszenica',
    description: 'Surowiec — pszenica',
    kind: 'ingredient',
    ingredientId: 'pszenica',
  },
  {
    id: 'kuk_ziar',
    lp: 2,
    label: 'kuk.Ziar',
    description: 'Kukurydza ziarno',
    kind: 'ingredient',
    ingredientId: 'kukurydza',
  },
  {
    id: 'pszenzyto',
    lp: 3,
    label: 'pszenżyto',
    description: 'Surowiec — pszenżyto',
    kind: 'ingredient',
    ingredientId: 'pszenzyto',
  },
  {
    id: 'jeczmien',
    lp: 4,
    label: 'jęczmień',
    description: 'Surowiec — jęczmień',
    kind: 'ingredient',
    ingredientId: 'jeczmien',
  },
  {
    id: 'rzepak',
    lp: 5,
    label: 'rzepak',
    description: 'Śruta / rzepak',
    kind: 'ingredient',
    ingredientId: 'rzepak',
  },
  {
    id: 'kuk_km',
    lp: 6,
    label: 'kuk.KM',
    description: 'Kukurydza mielona',
    kind: 'ingredient',
    ingredientId: 'kukurydza',
  },
  {
    id: 'kuk_kk',
    lp: 7,
    label: 'kuk.KK',
    description: 'Kukurydza kruszona',
    kind: 'ingredient',
    ingredientId: 'kukurydza_kruszona',
  },
  {
    id: 'mzkr',
    lp: 8,
    label: 'MZKR',
    description: 'Mapowanie: MZKR-G',
    kind: 'mix',
    mixId: 'MZKR-G',
  },
  {
    id: 'pkpj',
    lp: 9,
    label: 'PKPJ',
    description: 'Mapowanie: PKPJ',
    kind: 'mix',
    mixId: 'PKPJ',
  },
  {
    id: 'pk',
    lp: 10,
    label: 'PK',
    description: 'Mapowanie: PK',
    kind: 'mix',
    mixId: 'PK',
  },
  {
    id: 'mzkq',
    lp: 11,
    label: 'MZKQ',
    description: 'Mapowanie: MZKR-Q',
    kind: 'mix',
    mixId: 'MZKR-Q',
  },
  {
    id: 'mzkrf',
    lp: 12,
    label: 'MZKRF',
    description: 'Mapowanie: MZKR-F',
    kind: 'mix',
    mixId: 'MZKR-F',
  },
  {
    id: 'kj',
    lp: 13,
    label: 'KJ',
    description: 'Opcjonalnie: mieszanka KJ',
    kind: 'mix',
    mixId: 'KJ',
    optional: true,
  },
];

export const MIX_TO_INVENTORY_ID: Record<MixId, InventoryItemId> = {
  'MZKR-G': 'mzkr',
  PKPJ: 'pkpj',
  PK: 'pk',
  'MZKR-Q': 'mzkq',
  'MZKR-F': 'mzkrf',
  KJ: 'kj',
};

export const MIX_TO_INVENTORY_LABEL: Record<MixId, string> = {
  'MZKR-G': 'MZKR',
  PKPJ: 'PKPJ',
  PK: 'PK',
  'MZKR-Q': 'MZKQ',
  'MZKR-F': 'MZKRF',
  KJ: 'KJ (opc.)',
};

export const POLISH_MONTHS = [
  'Styczeń',
  'Luty',
  'Marzec',
  'Kwiecień',
  'Maj',
  'Czerwiec',
  'Lipiec',
  'Sierpień',
  'Wrzesień',
  'Październik',
  'Listopad',
  'Grudzień',
];

export const EMPTY_BAX_PRODUCTION: Record<MixId, number> = {
  'MZKR-Q': 0,
  'MZKR-F': 0,
  'MZKR-G': 0,
  PKPJ: 0,
  PK: 0,
  KJ: 0,
};

export const EMPTY_BAG_PRODUCTION: Record<BagSkuId, number> = {
  pszenica_30: 0,
  kukurydza_ziarno_30: 0,
  pszenzyto_30: 0,
  jeczmien_30: 0,
  sruta_rzepakowa_25: 0,
  kukurydza_mielona_25: 0,
  kukurydza_kruszona_25: 0,
  miesz_mzkr_25: 0,
  miesz_pkpj_25: 0,
  miesz_pk_25: 0,
  miesz_mzkq_20: 0,
};

export function createEmptyInventoryItems(): Record<
  InventoryItemId,
  { paletyKg: number; baxyKg: number; baxySzt: number }
> {
  return {
    pszenica: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    kuk_ziar: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    pszenzyto: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    jeczmien: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    rzepak: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    kuk_km: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    kuk_kk: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    mzkr: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    pkpj: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    pk: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    mzkq: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    mzkrf: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
    kj: { paletyKg: 0, baxyKg: 0, baxySzt: 0 },
  };
}
