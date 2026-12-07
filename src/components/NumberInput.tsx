import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export interface NumberInputProps {
  value: number | string;
  onValueChange: (nextValue: string) => void;
  min?: number;
  max?: number;
  step?: number;
  compact?: boolean;
  mono?: boolean;
  align?: 'left' | 'center';
  title?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

function getStepPrecision(step: number): number {
  const str = String(step);
  if (str.includes('e-')) {
    const exp = Number(str.split('e-')[1]);
    return Number.isFinite(exp) ? exp : 0;
  }
  const dot = str.indexOf('.');
  return dot >= 0 ? str.length - dot - 1 : 0;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  compact = false,
  mono = false,
  align = 'left',
  title,
  placeholder,
  className = 'w-full',
  disabled = false,
}) => {
  const numericVal = typeof value === 'number' ? value : Number(value);
  const isValidNum = value !== '' && Number.isFinite(numericVal);

  const atMax = max !== undefined && isValidNum && numericVal >= max;
  const atMin = min !== undefined && isValidNum && numericVal <= min;

  const adjust = (direction: 1 | -1) => {
    if (disabled) return;
    const base = isValidNum ? numericVal : min ?? 0;
    const precision = getStepPrecision(step);
    let next = Number((base + direction * step).toFixed(precision));
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    onValueChange(String(next));
  };

  return (
    <div
      title={title}
      className={`inline-flex items-stretch overflow-hidden border transition-colors focus-within:border-[#4F73DC] ${
        compact
          ? 'rounded-md border-[#2A2A2A] bg-[#141414]'
          : 'rounded-lg border-[#333333] bg-[#101010]'
      } ${disabled ? 'opacity-60' : ''} ${className}`}
    >
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onValueChange(e.target.value)}
        className={`min-w-0 flex-1 bg-transparent text-xs text-[#EDEDED] tabular-nums focus:outline-none ${
          compact ? 'px-1.5 py-0.5' : 'px-2.5 py-1.5'
        } ${mono ? 'font-mono' : ''} ${align === 'center' ? 'text-center' : 'text-left'}`}
      />
      <div
        className={`flex shrink-0 flex-col justify-center border-l border-[#262626] bg-[#161616] ${
          compact ? 'w-[18px] gap-[1px] p-[2px]' : 'w-[22px] gap-[2px] p-[2px]'
        }`}
      >
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || atMax}
          onClick={() => adjust(1)}
          aria-label="Increase value"
          className="flex flex-1 items-center justify-center rounded-[3px] bg-[#222222] text-[#A3A3A3] hover:bg-[#2F2F2F] hover:text-[#EDEDED] active:bg-[#1A1A1A] disabled:opacity-30"
        >
          <ChevronUp className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} strokeWidth={2.4} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || atMin}
          onClick={() => adjust(-1)}
          aria-label="Decrease value"
          className="flex flex-1 items-center justify-center rounded-[3px] bg-[#222222] text-[#A3A3A3] hover:bg-[#2F2F2F] hover:text-[#EDEDED] active:bg-[#1A1A1A] disabled:opacity-30"
        >
          <ChevronDown className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
};
