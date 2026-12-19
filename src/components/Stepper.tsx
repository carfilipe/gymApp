import { useEffect, useState } from 'react';
import { parseNumber } from '../domain/format';

interface Props { value: number; onChange: (v: number) => void; step: number; unit: string; min?: number; decimals?: number; label: string }

/**
 * Stepper grande (alvo ≥44 px). Toque no número para escrever diretamente.
 * O valor escrito é entregue a cada tecla (não só ao sair do campo): no iOS, tocar num botão
 * com o teclado aberto nem sempre tira o foco do campo, e o "Registar" gravaria o valor antigo.
 */
export function Stepper({ value, onChange, step, unit, min = 0, decimals = 2, label }: Props) {
  const fmt = (v: number) => Number(v.toFixed(decimals)).toString().replace('.', ',');
  const [draft, setDraft] = useState(fmt(value));
  // Só reescreve o campo quando o valor muda por fora (botões −/+, pré-preenchimento);
  // assim "82," a meio da escrita não passa a "82".
  useEffect(() => { setDraft(d => (parseNumber(d, decimals, min) === value ? d : fmt(value))); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const type = (text: string) => {
    setDraft(text);
    const n = parseNumber(text, decimals, min);
    if (n !== null && n !== value) onChange(n);
  };
  const commit = () => { if (parseNumber(draft, decimals, min) === null) setDraft(fmt(value)); };
  return (
    <div className="stepper">
      <button type="button" aria-label={`Menos ${fmt(step)} ${unit}`} onClick={() => onChange(Math.max(min, Number((value - step).toFixed(decimals))))}>−</button>
      <label className="val">
        <input inputMode="decimal" aria-label={label} value={draft} onChange={e => type(e.target.value)}
          onFocus={e => e.target.select()} onBlur={commit} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        <small>{unit}</small>
      </label>
      <button type="button" aria-label={`Mais ${fmt(step)} ${unit}`} onClick={() => onChange(Number((value + step).toFixed(decimals)))}>+</button>
    </div>
  );
}
