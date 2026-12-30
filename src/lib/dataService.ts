import type {
  BagSkuMeta,
  ClosingStockDayDoc,
  DisplayUnit,
  IngredientMeta,
  InventoryDayDoc,
  ProductionDayDoc,
  RecipeDoc,
  WeeklyForecastDoc,
  WorkspaceSettings,
} from '../types';

const LOCAL_CACHE_KEY = 'paszplan_local_state_v1';

export interface LocalWorkspaceState {
  settings: WorkspaceSettings;
  recipes: RecipeDoc[];
  productionDays: ProductionDayDoc[];
  inventoryDays: InventoryDayDoc[];
  forecasts: WeeklyForecastDoc[];
  ingredients?: IngredientMeta[];
  bagSkus?: BagSkuMeta[];
  bagMinStockKg?: Record<string, number>;
  bagStockKg?: Record<string, number>;
  closingStockDays?: ClosingStockDayDoc[];
  displayUnit?: DisplayUnit;
}

export function loadLocalCache(): LocalWorkspaceState | null {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LocalWorkspaceState;
  } catch {
    return null;
  }
}

export function saveLocalCache(state: LocalWorkspaceState): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
