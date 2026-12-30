import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import type { RecipeDoc } from '../types';
import {
  parseExcelImportFile,
  type ParsedExcelImport,
} from '../lib/excelAdapter';
import { formatShortDatePl } from '../lib/forecastEngine';

interface ExcelViewProps {
  recipes: RecipeDoc[];
  saving: boolean;
  canPlan: boolean;
  readOnly?: boolean;
  onExportXlsx: () => void;
  onExportCsv: () => void;
  onCommitImport: (parsed: ParsedExcelImport) => Promise<void>;
}

export const ExcelView: React.FC<ExcelViewProps> = ({
  recipes,
  saving,
  canPlan,
  readOnly = false,
  onExportXlsx,
  onExportCsv,
  onCommitImport,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedExcelImport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setParsing(true);
    try {
      const result = await parseExcelImportFile(file, recipes);
      setParsed(result);
    } catch (e) {
      setError(
        `Nie udało się odczytać pliku: ${
          e instanceof Error ? e.message : 'nieznany błąd'
        }`
      );
      setParsed(null);
    } finally {
      setParsing(false);
    }
  };

  const handleCommit = async () => {
    if (!parsed) return;
    await onCommitImport(parsed);
    setParsed(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Import i eksport Excel (.xlsx)
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Pełna zgodność z obiegiem dotychczasowych arkuszy Tabel 1–5 oraz
          eksport gotowego planu tygodniowego.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Export panel */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-start gap-3">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Eksport skoroszytu i raportów
              </h2>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                Pobierz wielozakładkowy plik Excel zawierający prognozę na
                najbliższy tydzień, bilans surowców oraz wszystkie 5 tabel
                roboczych (Tabele 1–5).
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportXlsx}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Pobierz pełny Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Pobierz samą prognozę (.csv)
            </button>
          </div>
        </div>

        {/* Import panel */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-start gap-3">
            <Upload className="w-5 h-5 text-slate-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Import danych z pliku .xlsx / .xls
              </h2>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                Parser automatycznie rozpoznaje arkusze Tabel 1, 2, 4 i 5
                (obsługuje daty DD.MM.RRRR, warianty nazw kuk.Ziar / kuk,Ziar
                oraz mapowanie MZKR → MZKR-G).
              </p>
            </div>
          </div>

          <div className="pt-2">
            {readOnly ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md p-3">
                Import plików do bazy jest wyłączony w trybie gościa (tylko
                podgląd). Zaloguj się, aby wgrać własne arkusze Excel.
              </p>
            ) : (
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border file:border-slate-300 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100 cursor-pointer"
              />
            )}
          </div>

          {parsing && (
            <p className="text-xs text-slate-500">Analizowanie arkuszy…</p>
          )}

          {error && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>

      {/* Preview of parsed import */}
      {parsed && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Podgląd importu: {parsed.fileName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Wykryte arkusze: {parsed.sheetNames.join(', ')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCommit}
              disabled={
                saving ||
                (parsed.detectedRecipes.length === 0 &&
                  parsed.detectedProductionDays.length === 0 &&
                  !parsed.detectedInventory)
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              Zatwierdź i zapisz dane
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="border border-slate-200 rounded-md p-3">
              <div className="text-xs text-slate-500">Tabela 1 · Receptury</div>
              <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                {parsed.detectedRecipes.length > 0
                  ? `${parsed.detectedRecipes.length} mieszanek`
                  : 'nie wykryto'}
              </div>
              {parsed.detectedRecipes.length > 0 && !canPlan && (
                <div className="mt-1 text-[11px] text-amber-700">
                  Zapis receptur wymaga roli planista lub admin.
                </div>
              )}
            </div>

            <div className="border border-slate-200 rounded-md p-3">
              <div className="text-xs text-slate-500">
                Tabele 2 i 4 · Produkcja
              </div>
              <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                {parsed.detectedProductionDays.length > 0
                  ? `${parsed.detectedProductionDays.length} dni z wpisami`
                  : 'nie wykryto'}
              </div>
              {parsed.detectedProductionDays.length > 0 && (
                <div className="mt-1 text-[11px] font-mono text-slate-500">
                  {formatShortDatePl(parsed.detectedProductionDays[0].dateId)} –{' '}
                  {formatShortDatePl(
                    parsed.detectedProductionDays[
                      parsed.detectedProductionDays.length - 1
                    ].dateId
                  )}
                </div>
              )}
            </div>

            <div className="border border-slate-200 rounded-md p-3">
              <div className="text-xs text-slate-500">Tabela 5 · Magazyn</div>
              <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                {parsed.detectedInventory
                  ? formatShortDatePl(parsed.detectedInventory.dateId)
                  : 'nie wykryto'}
              </div>
            </div>
          </div>

          {parsed.warnings.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs text-amber-900 space-y-1">
              {parsed.warnings.map((w, i) => (
                <div key={i}>· {w}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
