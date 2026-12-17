import { useEffect, useState } from 'react';

interface Props { value: number; onChange: (v: number) => void; step: number; unit: string; min?: number; decimals?: number; label: string }

/** Stepper grande (alvo ≥44 px). Toque no número para escrever diretamente. */
export function Stepper({ value, onChange, step, unit, min = 0, decimals = 2, label }: Props) {
  const [draft, setDraft] = useState(fmt(value));
  useEffect(() => setDraft(fmt(value)), [value]);
  function fmt(v: number) { return Number(v.toFixed(decimals)).toString().replace('.', ','); }
  const commit = () => {
    const n = parseFloat(draft.replace(',', '.'));
    if (Number.isFinite(n) && n >= min) onChange(Number(n.toFixed(decimals)));
    else setDraft(fmt(value));
  };
  return (
    <div className="stepper">
      <button type="button" aria-label={`Menos ${fmt(step)} ${unit}`} onClick={() => onChange(Math.max(min, Number((value - step).toFixed(decimals))))}>−</button>
      <label className="val">
        <input inputMode="decimal" aria-label={label} value={draft} onChange={e => setDraft(e.target.value)}
          onFocus={e => e.target.select()} onBlur={commit} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        <small>{unit}</small>
      </label>
      <button type="button" aria-label={`Mais ${fmt(step)} ${unit}`} onClick={() => onChange(Number((value + step).toFixed(decimals)))}>+</button>
    </div>
  );
}
