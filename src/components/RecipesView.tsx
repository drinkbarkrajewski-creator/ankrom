import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import type {
  BagSkuMeta,
  DisplayUnit,
  IngredientId,
  IngredientMeta,
  MixId,
  RecipeDoc,
} from '../types';
import {
  computeRecipeWeight,
  formatAltWeight,
  formatDec,
  formatUnitValue,
  kgToUnit,
  unitToKg,
} from '../lib/forecastEngine';
import { DEFAULT_RECIPES } from '../lib/sampleData';
import { NumericStepperInput } from './NumericStepperInput';

interface RecipesViewProps {
  displayUnit: DisplayUnit;
  recipes: RecipeDoc[];
  ingredients: IngredientMeta[];
  bagSkus: BagSkuMeta[];
  canPlan: boolean;
  saving: boolean;
  onSaveRecipes: (next: RecipeDoc[]) => Promise<void>;
  onAddRecipe: (
    recipe: RecipeDoc,
    createBagSku?: { bagWeightKg: number; label: string }
  ) => Promise<void>;
  onDeleteRecipe: (mixId: MixId) => Promise<void>;
  onAddIngredient: (ing: IngredientMeta) => void;
  onAddBagSku: (sku: BagSkuMeta) => void;
}

function slugifyId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/ł/g, 'l')
    .replace(/ą/g, 'a')
    .replace(/ć/g, 'c')
    .replace(/ę/g, 'e')
    .replace(/ń/g, 'n')
    .replace(/ó/g, 'o')
    .replace(/ś/g, 's')
    .replace(/[źż]/g, 'z')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

export const RecipesView: React.FC<RecipesViewProps> = ({
  displayUnit,
  recipes,
  ingredients,
  bagSkus,
  canPlan,
  saving,
  onSaveRecipes,
  onAddRecipe,
  onDeleteRecipe,
  onAddIngredient,
  onAddBagSku,
}) => {
  const [draft, setDraft] = useState<RecipeDoc[]>(() =>
    recipes.map((r) => ({ ...r, ingredients: { ...r.ingredients } }))
  );
  const [dirty, setDirty] = useState(false);

  // Add new recipe/product panel state
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPackaging, setNewPackaging] = useState<'bax' | 'bag'>('bax');
  const [newWeightKg, setNewWeightKg] = useState(1300);
  const [newMinBax, setNewMinBax] = useState(2);
  const [copyFromMixId, setCopyFromMixId] = useState<string>('');
  const [newProductError, setNewProductError] = useState<string | null>(null);

  // Add new ingredient inline state
  const [showAddIng, setShowAddIng] = useState(false);
  const [newIngLabel, setNewIngLabel] = useState('');

  // Add standalone bag SKU state
  const [showAddBag, setShowAddBag] = useState(false);
  const [newBagLabel, setNewBagLabel] = useState('');
  const [newBagWeight, setNewBagWeight] = useState(25);
  const [newBagKind, setNewBagKind] = useState<'ingredient' | 'mix'>('mix');
  const [newBagRefId, setNewBagRefId] = useState<string>('');

  useEffect(() => {
    setDraft(recipes.map((r) => ({ ...r, ingredients: { ...r.ingredients } })));
    setDirty(false);
  }, [recipes]);

  const handleIngChange = (mixId: MixId, ingId: IngredientId, val: number) => {
    if (!canPlan) return;
    const safe = Math.max(0, Math.round(val));
    setDraft((prev) =>
      prev.map((r) => {
        if (r.mixId !== mixId) return r;
        const nextIngredients = { ...r.ingredients, [ingId]: safe };
        const nextWeight = ingredients.reduce(
          (sum, ing) => sum + (Number(nextIngredients[ing.id]) || 0),
          0
        );
        return {
          ...r,
          ingredients: nextIngredients,
          baxWeightKg: nextWeight > 0 ? nextWeight : r.baxWeightKg,
        };
      })
    );
    setDirty(true);
  };

  const handleMinStockChange = (mixId: MixId, val: number) => {
    if (!canPlan) return;
    const safe = Math.max(0, val);
    setDraft((prev) =>
      prev.map((r) => (r.mixId === mixId ? { ...r, minStockBax: safe } : r))
    );
    setDirty(true);
  };

  const handleResetDefaults = () => {
    if (!canPlan) return;
    setDraft(
      DEFAULT_RECIPES.map((r) => ({ ...r, ingredients: { ...r.ingredients } }))
    );
    setDirty(true);
  };

  const handleSave = async () => {
    await onSaveRecipes(draft);
    setDirty(false);
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewProductError(null);
    const trimmed = newName.trim();
    if (!trimmed) {
      setNewProductError('Podaj nazwę nowego produktu lub receptury.');
      return;
    }
    const cleanId = trimmed
      .toUpperCase()
      .replace(/[^A-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
    if (!cleanId) {
      setNewProductError('Nazwa musi zawierać litery lub cyfry.');
      return;
    }
    if (draft.some((r) => r.mixId.toLowerCase() === cleanId.toLowerCase())) {
      setNewProductError(`Produkt „${cleanId}” już istnieje w tabeli.`);
      return;
    }

    const template = copyFromMixId
      ? draft.find((r) => r.mixId === copyFromMixId)
      : null;

    const ingMap: Record<string, number> = {};
    for (const ing of ingredients) {
      ingMap[ing.id] = template ? Number(template.ingredients[ing.id]) || 0 : 0;
    }

    const computedSum = ingredients.reduce(
      (s, ing) => s + (ingMap[ing.id] || 0),
      0
    );
    const baxW =
      newPackaging === 'bax'
        ? computedSum > 0
          ? computedSum
          : Math.max(1, newWeightKg || 1300)
        : computedSum > 0
        ? computedSum
        : 1300;

    const newRecipe: RecipeDoc = {
      mixId: cleanId,
      label: trimmed,
      baxWeightKg: baxW,
      minStockBax: Math.max(0, newMinBax),
      sortOrder: draft.length + 1,
      ingredients: ingMap,
      isCustom: true,
    };

    await onAddRecipe(
      newRecipe,
      newPackaging === 'bag'
        ? {
            bagWeightKg: Math.max(1, newWeightKg || 25),
            label: `${trimmed} ${Math.max(1, newWeightKg || 25)}KG`,
          }
        : undefined
    );

    setNewName('');
    setNewPackaging('bax');
    setNewWeightKg(1300);
    setNewMinBax(2);
    setCopyFromMixId('');
    setShowAddProduct(false);
  };

  const handleCreateIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newIngLabel.trim();
    if (!label) return;
    const id = slugifyId(label);
    if (!id || ingredients.some((i) => i.id === id)) {
      setNewIngLabel('');
      setShowAddIng(false);
      return;
    }
    onAddIngredient({ id, label, isCustom: true });
    setNewIngLabel('');
    setShowAddIng(false);
  };

  const handleCreateBagSku = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newBagLabel.trim();
    if (!label) return;
    const id = `${slugifyId(label)}_${Math.max(1, newBagWeight)}`;
    if (bagSkus.some((s) => s.id === id)) return;
    onAddBagSku({
      id,
      label,
      bagWeightKg: Math.max(1, newBagWeight || 25),
      kind: newBagKind,
      ...(newBagKind === 'mix'
        ? { mixId: newBagRefId || recipes[0]?.mixId }
        : { ingredientId: newBagRefId || ingredients[0]?.id }),
      isCustom: true,
    });
    setNewBagLabel('');
    setShowAddBag(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Receptury i produkty — Tabela 1
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            <span>
              Skład każdej mieszanki w kg na 1 bax ({draft.length} produktów,{' '}
              {ingredients.length} składników)
            </span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>
              {canPlan
                ? 'Edycja aktywna — możesz dodawać własne produkty i receptury'
                : 'Tryb tylko do odczytu'}
            </span>
          </p>
        </div>

        {canPlan && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddProduct((v) => !v);
                setNewProductError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj produkt / recepturę
            </button>
            <button
              type="button"
              onClick={() => setShowAddIng((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Nowy składnik
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Przywróć wzorzec
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !dirty}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {dirty ? 'Zapisz receptury' : 'Zapisano'}
            </button>
          </div>
        )}
      </div>

      {/* Add New Product / Recipe Panel */}
      {showAddProduct && canPlan && (
        <form
          onSubmit={handleCreateProduct}
          className="bg-white border border-emerald-200 rounded-lg p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Nowy produkt / receptura
            </h2>
            <button
              type="button"
              onClick={() => setShowAddProduct(false)}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Zamknij formularz"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Nazwa produktu (kod)
              </span>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="np. MZKR-S lub LOCHY"
                className="mt-1 w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:border-emerald-700"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Typ pakowania
              </span>
              <select
                value={newPackaging}
                onChange={(e) => {
                  const val = e.target.value as 'bax' | 'bag';
                  setNewPackaging(val);
                  setNewWeightKg(val === 'bag' ? 25 : 1300);
                }}
                className="mt-1 w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md"
              >
                <option value="bax">Bax (duży worek / t)</option>
                <option value="bag">Worek 25 kg (+ Tabela 4)</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                {newPackaging === 'bag'
                  ? 'Waga worka [kg]'
                  : 'Domyślna waga baxa [kg]'}
              </span>
              <div className="mt-1">
                <NumericStepperInput
                  value={newWeightKg}
                  step={newPackaging === 'bag' ? 5 : 50}
                  min={1}
                  precision={0}
                  inputClassName="w-24"
                  onChange={setNewWeightKg}
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Próg min. [bax]
              </span>
              <div className="mt-1">
                <NumericStepperInput
                  value={newMinBax}
                  step={0.5}
                  min={0}
                  precision={1}
                  inputClassName="w-20"
                  onChange={setNewMinBax}
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Kopiuj skład z
              </span>
              <select
                value={copyFromMixId}
                onChange={(e) => setCopyFromMixId(e.target.value)}
                className="mt-1 w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md"
              >
                <option value="">Pusta receptura (0 kg)</option>
                {draft.map((r) => (
                  <option key={r.mixId} value={r.mixId}>
                    {r.mixId}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {newProductError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {newProductError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddProduct(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer"
            >
              Dodaj do receptur
            </button>
          </div>
        </form>
      )}

      {/* Add New Ingredient inline form */}
      {showAddIng && canPlan && (
        <form
          onSubmit={handleCreateIngredient}
          className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3"
        >
          <span className="text-xs font-medium text-slate-700">
            Nowy składnik (wiersz w Tabeli 1):
          </span>
          <input
            type="text"
            value={newIngLabel}
            onChange={(e) => setNewIngLabel(e.target.value)}
            placeholder="np. soja modyfikowana, melasa…"
            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer"
          >
            Dodaj składnik
          </button>
          <button
            type="button"
            onClick={() => setShowAddIng(false)}
            className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Anuluj
          </button>
        </form>
      )}

      {/* Tabela 1 Matrix */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto excel-grid-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-3 whitespace-nowrap sticky left-0 bg-slate-50 z-10">
                  Składnik [{displayUnit} / bax]
                </th>
                {draft.map((r) => (
                  <th
                    key={r.mixId}
                    className="py-2.5 px-3 text-right whitespace-nowrap"
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <span>{r.mixId}</span>
                      {r.isCustom && canPlan && (
                        <button
                          type="button"
                          onClick={() => void onDeleteRecipe(r.mixId)}
                          title={`Usuń recepturę ${r.mixId}`}
                          aria-label={`Usuń ${r.mixId}`}
                          className="text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {ingredients.map((ing) => (
                <tr key={ing.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap sticky left-0 bg-white z-10">
                    {ing.label}
                  </td>
                  {draft.map((r) => {
                    const valKg = r.ingredients[ing.id] || 0;
                    return (
                      <td key={r.mixId} className="py-1 px-2 text-right">
                        <NumericStepperInput
                          value={kgToUnit(valKg, displayUnit)}
                          step={displayUnit === 't' ? 0.05 : 5}
                          precision={displayUnit === 't' ? 3 : 0}
                          allowEmptyZero
                          disabled={!canPlan}
                          ariaLabel={`${ing.label} ${r.mixId}`}
                          className={
                            valKg > 0 ? 'border-emerald-300 bg-emerald-50/40' : ''
                          }
                          inputClassName={`w-16 ${
                            valKg > 0
                              ? 'text-slate-900 font-medium'
                              : 'text-slate-400'
                          }`}
                          onChange={(next) =>
                            handleIngChange(
                              r.mixId,
                              ing.id,
                              unitToKg(next, displayUnit)
                            )
                          }
                        />
                        {valKg > 0 && (
                          <div className="text-[10px] font-light font-mono text-slate-400 pr-1">
                            {formatAltWeight(valKg, displayUnit)}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900">
                <td className="py-2.5 px-3 sticky left-0 bg-slate-50 z-10">
                  SUMA [{displayUnit} / bax]
                </td>
                {draft.map((r) => {
                  const sum = computeRecipeWeight(r, ingredients);
                  const expected = r.isCustom
                    ? sum
                    : r.mixId.startsWith('MZKR')
                    ? 1301
                    : 1300;
                  const diff = !r.isCustom && sum !== expected;
                  return (
                    <td
                      key={r.mixId}
                      className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                        diff ? 'text-amber-700' : 'text-slate-900'
                      }`}
                    >
                      <div>{formatUnitValue(sum, displayUnit)}</div>
                      <div className="text-[10px] font-light text-slate-400">
                        {formatAltWeight(sum, displayUnit)}
                      </div>
                    </td>
                  );
                })}
              </tr>
              <tr className="border-t border-slate-200 bg-white text-xs">
                <td className="py-2.5 px-3 font-medium text-slate-700 sticky left-0 bg-white z-10">
                  Próg min. magazynu [{displayUnit}]
                </td>
                {draft.map((r) => {
                  const wKg = computeRecipeWeight(r, ingredients) || r.baxWeightKg || 1300;
                  const minKg = r.minStockBax * wKg;
                  return (
                    <td key={r.mixId} className="py-1.5 px-2 text-right">
                      <NumericStepperInput
                        value={kgToUnit(minKg, displayUnit)}
                        step={
                          displayUnit === 't'
                            ? Number((wKg / 2000).toFixed(2))
                            : Math.round(wKg / 2)
                        }
                        precision={displayUnit === 't' ? 2 : 0}
                        disabled={!canPlan}
                        ariaLabel={`Próg minimalny ${r.mixId}`}
                        inputClassName="w-20"
                        onChange={(next) => {
                          const nextKg = unitToKg(next, displayUnit);
                          handleMinStockChange(
                            r.mixId,
                            Number((nextKg / wKg).toFixed(2))
                          );
                        }}
                      />
                      <div className="text-[10px] font-light font-mono text-slate-400 pr-1">
                        {formatAltWeight(
                          minKg,
                          displayUnit,
                          `${formatDec(r.minStockBax)} bax`
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Worki 25 kg products list */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Produkty workowane (Tabela 4 — worki 25 / 30 / 20 kg)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Aktywne indeksy workowe używane w zakładkach Produkcja, Minima i
              Stany końcowe.
            </p>
          </div>
          {canPlan && (
            <button
              type="button"
              onClick={() => setShowAddBag((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj indeks workowy
            </button>
          )}
        </div>

        {showAddBag && canPlan && (
          <form
            onSubmit={handleCreateBagSku}
            className="px-4 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Nazwa worka
              </span>
              <input
                type="text"
                value={newBagLabel}
                onChange={(e) => setNewBagLabel(e.target.value)}
                placeholder="np. Miesz-NOWA 25KG"
                className="mt-1 w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Waga [kg]
              </span>
              <div className="mt-1">
                <NumericStepperInput
                  value={newBagWeight}
                  step={5}
                  min={1}
                  precision={0}
                  inputClassName="w-20"
                  onChange={setNewBagWeight}
                />
              </div>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Rodzaj</span>
              <select
                value={newBagKind}
                onChange={(e) => {
                  setNewBagKind(e.target.value as 'ingredient' | 'mix');
                  setNewBagRefId('');
                }}
                className="mt-1 w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="mix">Mieszanka z Tabeli 1</option>
                <option value="ingredient">Surowiec pojedynczy</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Powiązanie
              </span>
              <select
                value={newBagRefId}
                onChange={(e) => setNewBagRefId(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                {newBagKind === 'mix'
                  ? draft.map((r) => (
                      <option key={r.mixId} value={r.mixId}>
                        {r.mixId}
                      </option>
                    ))
                  : ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.label}
                      </option>
                    ))}
              </select>
            </label>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer h-[30px]"
            >
              Dodaj worek
            </button>
          </form>
        )}

        <div className="p-4 flex flex-wrap gap-2">
          {bagSkus.map((sku) => (
            <div
              key={sku.id}
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800"
            >
              <span className="font-semibold">{sku.label}</span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="font-mono text-slate-600">
                {sku.bagWeightKg} kg
              </span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="text-slate-500">
                {sku.kind === 'mix' ? `miesz. ${sku.mixId}` : 'surowiec'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
