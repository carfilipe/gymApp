import { useState } from 'react';
import { fmtDate, fmtNum } from '../domain/format';

export interface Pt { t: number; v: number; label?: string }

/** Gráfico de linha de uma série, com toque/arrasto para ler valores. */
export function LineChart({ data, unit, height = 180 }: { data: Pt[]; unit: string; height?: number }) {
  const [sel, setSel] = useState<number | null>(null);
  const W = 350, H = height, L = 36, R = 12, T = 14, B = 22;
  if (data.length === 0) return <div className="empty">Sem dados ainda.</div>;
  const vs = data.map(d => d.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const t0 = data[0].t, t1 = data[data.length - 1].t, span = Math.max(1, t1 - t0);
  const x = (t: number) => (data.length === 1 ? (L + W - R) / 2 : L + ((t - t0) / span) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [0, 0.5, 1].map(f => lo + f * (hi - lo));
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(d.t).toFixed(1)},${y(d.v).toFixed(1)}`).join('');
  const i = sel ?? data.length - 1;
  const p = data[i];

  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    let best = 0;
    data.forEach((d, k) => { if (Math.abs(x(d.t) - px) < Math.abs(x(data[best].t) - px)) best = k; });
    setSel(best);
  };

  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row between" aria-live="polite">
        <span className="muted" style={{ fontSize: 13 }}>{fmtDate(p.t)}{p.label ? ` · ${p.label}` : ''}</span>
        <span style={{ fontWeight: 600 }}>{fmtNum(p.v, 1)} {unit}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Evolução: de ${fmtNum(data[0].v, 1)} para ${fmtNum(data[data.length - 1].v, 1)} ${unit}`}
        style={{ touchAction: 'pan-y', display: 'block' }}
        onPointerDown={e => pick(e.clientX, e.currentTarget)} onPointerMove={e => e.buttons && pick(e.clientX, e.currentTarget)}>
        {ticks.map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth="1" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="var(--muted)">{fmtNum(v, 0)}</text>
          </g>
        ))}
        <text x={L} y={H - 6} fontSize="10" fill="var(--muted)">{fmtDate(t0)}</text>
        {data.length > 1 && <text x={W - R} y={H - 6} fontSize="10" fill="var(--muted)" textAnchor="end">{fmtDate(t1)}</text>}
        <line x1={x(p.t)} x2={x(p.t)} y1={T} y2={H - B} stroke="var(--muted)" strokeWidth="1" strokeDasharray="3 3" />
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(p.t)} cy={y(p.v)} r="5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
      </svg>
    </div>
  );
}
