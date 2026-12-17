import { useEffect, useMemo, useRef, useState } from 'react';
import type { Exercise, Muscle } from '../db/types';
import { bounds, cycle, draw, floorY, frameAt, highlightParts, MOTIONS, motionIdFor, toolFor, type Shape } from '../domain/motion';

const NONE: Muscle[] = [];
const PERIOD = 3400; // ms por repetição (subida + descida com pausas)

const FILL: Record<string, string> = {
  body: '#4A4741', far: '#2E2C28', prop: '#24221F', tool: '#A8A49C', cable: '#6E6A62',
  hi: 'var(--accent)', hi2: 'rgba(201, 169, 110, 0.5)', plate: '#8E8A82'
};

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Animação esquemática do movimento: boneco com o músculo principal a dourado e os
 * secundários a dourado translúcido. Toca em loop enquanto visível; toque = pausa.
 */
export function ExerciseAnimation({ exercise, secondary = NONE, size = 'lg' }: { exercise: Pick<Exercise, 'id' | 'muscle' | 'equipment' | 'motion'>; secondary?: Muscle[]; size?: 'lg' | 'sm' }) {
  const pick = motionIdFor(exercise);
  const motion = pick ? MOTIONS[pick.id] : null;
  const opts = useMemo(() => motion ? {
    tool: toolFor(motion, exercise.equipment),
    cable: exercise.equipment === 'Cabo',
    hi: highlightParts(exercise.muscle, secondary)
  } : null, [motion, exercise.equipment, exercise.muscle, secondary]);
  const box = useMemo(() => motion && opts ? bounds(motion, opts) : null, [motion, opts]);

  const [k, setK] = useState(1);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [visible, setVisible] = useState(true);
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible || !motion) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      if (!document.hidden) setK(cycle((now - t0) / PERIOD));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, motion]);

  if (!motion || !opts || !box) return null;
  const shapes: Shape[] = draw(motion, frameAt(motion, k), opts);
  const pad = 8;
  let [x0, y0, x1, y1] = box;
  // proporção fixa 4:3 para não haver saltos entre exercícios
  const w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2, ratio = 4 / 3;
  let vw = w, vh = h;
  if (w / h < ratio) vw = h * ratio; else vh = w / ratio;
  x0 -= (vw - (x1 - x0)) / 2; y0 -= (vh - (y1 - y0)) / 2; x1 = x0 + vw; y1 = y0 + vh;
  const fy = floorY(motion);

  return (
    <figure className={`anim ${size}`}>
      <svg ref={ref} viewBox={`${x0} ${y0} ${vw} ${vh}`} role="img"
        aria-label={`Animação: ${motion.label}${pick?.generic ? ' (genérica para o grupo muscular)' : ''}`}
        onClick={() => setPlaying(p => !p)}>
        {fy !== null && <line x1={x0} x2={x1} y1={fy} y2={fy} stroke="#2A2824" strokeWidth={2} />}
        {shapes.map((s, i) => s.k === 'line'
          ? <line key={i} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke={FILL[s.c]} strokeWidth={s.w} strokeLinecap="round" />
          : <circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.r} fill={FILL[s.f]} />)}
      </svg>
      {size === 'lg' && (
        <figcaption className="row between xs muted">
          <span>{motion.label}{pick?.generic ? ' · animação genérica' : ''}</span>
          <button type="button" className="btn link xs" onClick={() => setPlaying(p => !p)}>{playing ? 'Pausa' : 'Reproduzir'}</button>
        </figcaption>
      )}
    </figure>
  );
}
