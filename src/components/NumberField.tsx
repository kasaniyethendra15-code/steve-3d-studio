import { useRef, useState } from 'react';

interface NumberFieldProps {
  axis: 'x' | 'y' | 'z';
  value: number;
  step?: number;
  precision?: number;
  ariaLabel: string;
  onChange: (value: number) => void;
  onBatchStart?: () => void;
  onBatchEnd?: () => void;
}

export function NumberField({
  axis,
  value,
  step = 0.05,
  precision = 2,
  ariaLabel,
  onChange,
  onBatchStart,
  onBatchEnd,
}: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const scrubRef = useRef<{ startX: number; startVal: number } | null>(null);

  const displayValue = draft !== null ? draft : formatNumber(value, precision);

  const commitDraft = () => {
    if (draft === null) return;
    const parsed = Number.parseFloat(draft);
    if (Number.isFinite(parsed)) {
      onChange(parsed);
    }
    setDraft(null);
    onBatchEnd?.();
  };

  const handleScrubDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubRef.current = { startX: e.clientX, startVal: value };
    onBatchStart?.();
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!scrubRef.current) return;
    const dx = e.clientX - scrubRef.current.startX;
    const multiplier = e.shiftKey ? 0.2 : 1;
    const next = scrubRef.current.startVal + dx * step * 0.6 * multiplier;
    const rounded = Math.round(next * 1000) / 1000;
    onChange(rounded);
  };

  const handleScrubUp = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (scrubRef.current) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      scrubRef.current = null;
      onBatchEnd?.();
    }
  };

  return (
    <div className="num-field">
      <span
        className={`num-axis-chip ${axis}`}
        title={`Drag horizontally to scrub ${axis.toUpperCase()}`}
        onPointerDown={handleScrubDown}
        onPointerMove={handleScrubMove}
        onPointerUp={handleScrubUp}
        onPointerCancel={handleScrubUp}
      >
        {axis.toUpperCase()}
      </span>
      <input
        type="text"
        inputMode="decimal"
        className="num-input"
        aria-label={ariaLabel}
        value={displayValue}
        onFocus={(e) => {
          onBatchStart?.();
          setDraft(formatNumber(value, precision));
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const parsed = Number.parseFloat(e.target.value);
          if (Number.isFinite(parsed) && /^-?\d+(\.\d+)?$/.test(e.target.value.trim())) {
            onChange(parsed);
          }
        }}
        onBlur={() => {
          commitDraft();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commitDraft();
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraft(null);
            onBatchEnd?.();
            e.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}

function formatNumber(val: number, precision: number): string {
  const fixed = Number(val.toFixed(precision));
  return Object.is(fixed, -0) ? '0' : String(fixed);
}
