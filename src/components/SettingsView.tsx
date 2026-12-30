import React, { useEffect, useState } from 'react';
import { Database, Save } from 'lucide-react';
import type { DisplayUnit, WorkspaceSettings } from '../types';

interface SettingsViewProps {
  settings: WorkspaceSettings;
  displayUnit: DisplayUnit;
  onChangeDisplayUnit: (unit: DisplayUnit) => void;
  saving: boolean;
  onSaveSettings: (next: WorkspaceSettings) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  displayUnit,
  onChangeDisplayUnit,
  saving,
  onSaveSettings,
  onLoadSampleData,
}) => {
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraft(settings);
    setDirty(false);
  }, [settings]);

  const handleSave = async () => {
    await onSaveSettings(draft);
    setDirty(false);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Ustawienia zakładu
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Wybór jednostki miary, konfiguracja mapowania pozycji magazynowych
            (opcjonalne KJ) oraz domyślnych progów prognozy. Dane zapisują się
            automatycznie lokalnie w przeglądarce.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !dirty}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {dirty ? 'Zapisz ustawienia' : 'Zapisano'}
        </button>
      </div>

      {/* Global display unit setting */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Jednostka miary w całej aplikacji
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Wszystkie tabele (Plan, Minima, Produkcja, Stany końcowe, Magazyn,
              Receptury) będą wyświetlać główną wartość w wybranej jednostce.
              Poniżej cieńszą czcionką pokażą się automatyczne przeliczniki.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start sm:self-auto">
            {(
              [
                { id: 'kg', label: 'Kilogramy (kg)' },
                { id: 't', label: 'Tony (t)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeDisplayUnit(opt.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  displayUnit === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Plant & forecast defaults */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Parametry domyślne i Tabela 5
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">
              Nazwa zakładu
            </span>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => {
                setDraft({ ...draft, name: e.target.value });
                setDirty(true);
              }}
              className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-md"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-600">
              Domyślny bufor bezpieczeństwa [%]
            </span>
            <input
              type="number"
              min={0}
              max={100}
              value={draft.defaultBufferPercent}
              onChange={(e) => {
                setDraft({
                  ...draft,
                  defaultBufferPercent: Number(e.target.value) || 0,
                });
                setDirty(true);
              }}
              className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-md"
            />
          </label>
        </div>

        <div className="pt-2 border-t border-slate-200 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.includeKjInInventory}
              onChange={(e) => {
                setDraft({
                  ...draft,
                  includeKjInInventory: e.target.checked,
                });
                setDirty(true);
              }}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
            />
            <div>
              <div className="text-sm font-medium text-slate-900">
                Pokaż opcjonalny wiersz „KJ” w Tabeli 5 (Magazyn)
              </div>
              <div className="text-xs text-slate-500">
                Domyślne mapowanie: MZKR → MZKR-G, MZKQ → MZKR-Q, MZKRF → MZKR-F,
                PKPJ → PKPJ, PK → PK. Włączenie opcji dodaje pozycję 13 (KJ) do
                codziennej inwentaryzacji i prognozy.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.defaultIncludeBagMixes}
              onChange={(e) => {
                setDraft({
                  ...draft,
                  defaultIncludeBagMixes: e.target.checked,
                });
                setDirty(true);
              }}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
            />
            <div>
              <div className="text-sm font-medium text-slate-900">
                Domyślnie doliczaj mieszanki workowane z Tabeli 4 do prognozy
              </div>
              <div className="text-xs text-slate-500">
                Przelicza kg worków Miesz-MZKR, Miesz-PKPJ, Miesz-PK i Miesz-MZKQ
                na równoważną liczbę baxów.
              </div>
            </div>
          </label>
        </div>
      </div>

      {/* Sample data loader */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-slate-600 mt-0.5 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Dane referencyjne (Maj 2026)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
              Ręczne wczytanie lub przywrócenie danych z przesłanych tabel (Tabela
              1: 6 receptur, Tabela 2: 37 baxów, Tabela 4: 32 950 kg worków oraz
              przykładowy bilans Tabeli 5).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLoadSampleData}
          disabled={saving}
          className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          Załaduj dane przykładowe
        </button>
      </div>
    </div>
  );
};
