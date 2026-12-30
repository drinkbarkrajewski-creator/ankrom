import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface NumericStepperInputProps {
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
  precision?: number;
  allowEmptyZero?: boolean;
}

/**
 * Pole liczbowe ze strzałkami góra/dół oraz swobodną ręczną edycją (kropka lub przecinek)
 * bez sztucznego blokowania górnego limitu i bez przerywania wpisywania liczb dziesiętnych.
 */
export const NumericStepperInput: React.FC<NumericStepperInputProps> = ({
  value,
  onChange,
  step = 1,
  min = 0,
  disabled = false,
  placeholder = '0',
  ariaLabel,
  className = '',
  inputClassName = '',
  precision = 2,
  allowEmptyZero = false,
}) => {
  const formatVal = (v: number): string => {
    if (allowEmptyZero && v === 0) return '';
    return String(Number(v.toFixed(precision)));
  };

  const [text, setText] = useState<string>(() => formatVal(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatVal(value));
    }
  }, [value, focused]);

  const parseRaw = (raw: string): number | null => {
    const cleaned = raw.replace(/\s/g, '').replace(',', '.');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num)) return null;
    return Math.max(min, num);
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow typing digits, comma, dot only
    if (!/^[0-9.,]*$/.test(raw)) return;
    setText(raw);
    if (raw.trim() === '') {
      onChange(min);
      return;
    }
    const parsed = parseRaw(raw);
    if (parsed !== null) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = parseRaw(text);
    const finalVal = parsed !== null ? Number(parsed.toFixed(precision)) : min;
    onChange(finalVal);
    setText(formatVal(finalVal));
  };

  const bump = (delta: number) => {
    if (disabled) return;
    const base = parseRaw(text) ?? value ?? 0;
    const next = Math.max(min, Number((base + delta).toFixed(precision)));
    onChange(next);
    setText(formatVal(next));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      bump(e.shiftKey ? step * 5 : step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      bump(-(e.shiftKey ? step * 5 : step));
    }
  };

  return (
    <div
      className={`inline-flex items-stretch border border-slate-300 rounded-md bg-white overflow-hidden focus-within:border-emerald-700 focus-within:ring-1 focus-within:ring-emerald-700 ${
        disabled ? 'opacity-70 bg-slate-50' : ''
      } ${className}`}
    >
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={text}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onFocus={(e) => {
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={handleBlur}
        onChange={handleTextChange}
        onKeyDown={handleKeyDown}
        className={`min-w-0 w-16 px-2 py-1 text-right text-xs font-mono tabular-nums text-slate-900 bg-transparent focus:outline-none disabled:cursor-default ${inputClassName}`}
      />
      {!disabled && (
        <div className="flex flex-col border-l border-slate-200 bg-slate-50 w-5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={() => bump(step)}
            aria-label={`Zwiększ ${ariaLabel || 'wartość'}`}
            className="flex-1 flex items-center justify-center text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer border-b border-slate-200"
          >
            <ChevronUp className="w-3 h-3" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={() => bump(-step)}
            aria-label={`Zmniejsz ${ariaLabel || 'wartość'}`}
            className="flex-1 flex items-center justify-center text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
