export type MixId = string;

export type IngredientId = string;

export type BagSkuId = string;

export type InventoryItemId =
  | 'pszenica'
  | 'kuk_ziar'
  | 'pszenzyto'
  | 'jeczmien'
  | 'rzepak'
  | 'kuk_km'
  | 'kuk_kk'
  | 'mzkr'
  | 'pkpj'
  | 'pk'
  | 'mzkq'
  | 'mzkrf'
  | 'kj'
  | string;

export type UserRole = 'admin' | 'planista' | 'magazynier';

export type ProductChannel = 'all' | 'bax' | 'bags';

export type DisplayUnit = 'kg' | 't';

export type PlanHorizon = '1d' | '1w' | '2w' | '3w' | 'custom';
export type AllocationMode = 'tons' | 'bax';

export interface IngredientMeta {
  id: IngredientId;
  label: string;
  isCustom?: boolean;
}

export interface BagSkuMeta {
  id: BagSkuId;
  label: string;
  bagWeightKg: number;
  kind: 'ingredient' | 'mix';
  ingredientId?: IngredientId;
  mixId?: MixId;
  isCustom?: boolean;
}

export interface WorkspaceSettings {
  name: string;
  ownerId: string;
  includeKjInInventory: boolean;
  defaultWindowWeeks: number;
  defaultBufferPercent: number;
  defaultIncludeBagMixes: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface WorkspaceMember {
  uid: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  email?: string;
  updatedAt?: unknown;
}

export interface RecipeDoc {
  mixId: MixId;
  label: string;
  baxWeightKg: number;
  minStockBax: number;
  sortOrder: number;
  ingredients: Record<IngredientId, number>;
  isCustom?: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface ProductionDayDoc {
  dateId: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  baxProduction: Record<MixId, number>;
  bagProductionKg: Record<BagSkuId, number>;
  note: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface InventoryEntryValue {
  paletyKg: number;
  baxyKg: number;
  baxySzt: number;
}

export interface InventoryDayDoc {
  dateId: string; // YYYY-MM-DD
  items: Record<InventoryItemId, InventoryEntryValue>;
  note: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface ClosingStockLine {
  productId: string;
  label: string;
  channel: 'bax' | 'bags';
  unitWeightKg: number;
  openingKg: number;
  producedKg: number;
  issuedKg: number;
  closingKg: number;
}

export interface ClosingStockDayDoc {
  dateId: string; // YYYY-MM-DD
  baxLines: Record<string, { openingKg: number; producedKg: number; issuedKg: number; closingKg: number }>;
  bagLines: Record<string, { openingKg: number; producedKg: number; issuedKg: number; closingKg: number }>;
  note: string;
  savedAt: string;
}

export interface WeeklyForecastDoc {
  weekId: string; // YYYY-WXX
  windowWeeks: number;
  bufferPercent: number;
  includeBagMixes: boolean;
  manualOverrides: Partial<Record<MixId, number>>;
  overrideNotes: Partial<Record<MixId, string>>;
  status: 'draft' | 'approved';
  updatedAt?: unknown;
  updatedBy?: string;
}

export type ForecastPriority = 'Pilne' | 'Uzupełnij' | 'Zapas OK';

export interface CapacityAnalysis {
  activeDaysCount: number;
  totalProducedTons: number;
  avgDailyTons: number;
  avgDailyBax: number;
  maxDailyTons: number;
  maxDailyBax: number;
  maxDailyDateId: string | null;
  realisticDailyLimitTons: number;
}

export interface MixForecastRow {
  mixId: MixId;
  inventoryLabel: string;
  baxWeightKg: number;
  avgDailyDemandTons: number;
  avgWeeklyBaxFromTable2: number;
  avgWeeklyBaxFromBags: number;
  avgWeeklyDemandBax: number;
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
  phase1MinTons: number;
  phase2DemandTons: number;
  systemRecommendedTons: number;
  systemRecommendedBax: number;
  manualOverrideBax: number | null;
  finalPlannedBax: number;
  finalPlannedKg: number;
  finalPlannedTons: number;
  stockAfterPlanTons: number;
  daysOfCoverBefore: number;
  daysOfCoverAfter: number;
  queueOrder: number;
  priority: ForecastPriority;
  reason: string;
  overrideNote: string;
  hasInventoryMapping: boolean;
}

export interface BagForecastRow {
  skuId: BagSkuId;
  label: string;
  bagWeightKg: number;
  avgDailyKg: number;
  horizonDemandKg: number;
  currentStockKg: number;
  minStockKg: number;
  deficitToMinKg: number;
  recommendedKg: number;
  recommendedBags: number;
  priority: ForecastPriority;
}

export interface ScheduleSlot {
  slotLabel: string;
  capacityTons: number;
  usedTons: number;
  items: { mixId: MixId; tons: number; baxes: number; isUrgent: boolean }[];
}

export interface IngredientRequirementRow {
  ingredientId: IngredientId;
  label: string;
  requiredKg: number;
  currentStockKg: number | null;
  deltaKg: number | null;
  status: 'Brak' | 'Niski' | 'OK' | 'Poza ewidencją';
}

export type AppView =
  | 'forecast'
  | 'minDemand'
  | 'production'
  | 'closingStock'
  | 'inventory'
  | 'recipes'
  | 'excel'
  | 'settings';
