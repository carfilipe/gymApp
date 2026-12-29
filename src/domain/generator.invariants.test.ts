import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../db/seed';
import type { Muscle } from '../db/types';
import { EXERCISE_INFO } from './exerciseInfo';
import { EXTRA_INFO } from './libraryExtra';
import { DEFAULT_ANSWERS, generatePlan, type Answers, type Goal, type Limitation, type SplitPref, type Experience, type Priority } from './generator';

/**
 * Invariantes da metodologia, verificados em TODAS as combinações de respostas relevantes
 * (objetivo × dias × tempo × experiência × divisão × limitação × prioridade × semente).
 * Um plano gerado tem de ser sempre seguro, executável no tempo indicado e equilibrado.
 */
const byId = new Map(LIBRARY.map(e => [e.id, e]));
const secondary = (id: string): Muscle[] => (EXERCISE_INFO[id] ?? EXTRA_INFO[id])?.secondary ?? [];
const GOALS: Goal[] = ['hipertrofia', 'forca', 'manutencao'];
const SPLITS: SplitPref[] = ['auto', 'fullbody', 'upperlower', 'ppl'];
const EXP: Experience[] = ['intermedio', 'avancado'];
const LIMITS: (Limitation | null)[] = [null, 'ombro', 'lombar', 'joelho', 'cotovelo', 'punho'];
const PRIOS: Priority[][] = [[], ['Peito'], ['Braços', 'Glúteos']];

function* combos(): Generator<[string, Answers, number]> {
  for (const goal of GOALS) for (const days of [2, 3, 4, 5, 6]) for (const minutes of [45, 60, 75, 90])
    for (const experience of EXP) for (const split of SPLITS) for (const lim of LIMITS) for (const priorities of PRIOS) {
      const a: Answers = { ...DEFAULT_ANSWERS, goal, days, minutes, experience, split, limitations: lim ? [lim] : [], priorities };
      for (const seed of [0, 1]) yield [`${goal} ${days}d ${minutes}min ${experience} ${split} ${lim ?? '-'} ${priorities.join('+') || '-'} s${seed}`, a, seed];
    }
}

describe('gerador: invariantes em todas as combinações', () => {
  it('planos sempre válidos, seguros, no tempo e equilibrados', () => {
    const fails: string[] = [];
    let n = 0;
    for (const [name, a, seed] of combos()) {
      n++;
      const p = generatePlan(a, LIBRARY, seed);
      const f = (m: string) => fails.push(`${name}: ${m}`);
      if (p.days.length !== Math.min(6, Math.max(2, a.days))) f(`dias ${p.days.length}`);
      if (p.weeks < 3 || p.weeks > 8) f(`semanas ${p.weeks}`);
      const vol: Partial<Record<Muscle, number>> = {};
      // volume fracionado (1 principal + 0,5 secundários), só para os rácios de equilíbrio
      const frac: Partial<Record<Muscle, number>> = {};
      for (const d of p.days) {
        if (d.slots.length < 3) f(`${d.name} só com ${d.slots.length} exercícios`);
        if (d.minutes > a.minutes + 3) f(`${d.name} ${d.minutes} min > ${a.minutes}`);
        if (new Set(d.slots.map(s => s.exerciseId)).size !== d.slots.length) f(`${d.name} exercício repetido`);
        if (d.slots[0] && d.slots[0].repMin >= 10) f(`${d.name} começa por isolamento`);
        for (const s of d.slots) {
          const e = byId.get(s.exerciseId);
          if (!e) { f(`id inexistente ${s.exerciseId}`); continue; }
          if (!a.equipment.includes(e.equipment)) f(`equipamento ${s.exerciseId}`);
          if (!Number.isInteger(s.sets) || s.sets < 2 || s.sets > 5) f(`séries ${s.exerciseId} ${s.sets}`);
          if (!(s.repMin < s.repMax) || s.repMin < 3 || s.repMax > 20) f(`reps ${s.exerciseId} ${s.repMin}-${s.repMax}`);
          if (s.rirTarget < 0 || s.rirTarget > 4) f(`RIR ${s.rirTarget}`);
          if (s.restSec < 45 || s.restSec > 300) f(`descanso ${s.restSec}`);
          vol[e.muscle] = (vol[e.muscle] ?? 0) + s.sets;
          frac[e.muscle] = (frac[e.muscle] ?? 0) + s.sets;
          for (const m of secondary(e.id)) frac[m] = (frac[m] ?? 0) + s.sets / 2;
        }
      }
      const v = (m: Muscle) => vol[m] ?? 0;
      for (const m of ['Peito', 'Costas', 'Quadríceps', 'Isquiotibiais'] as Muscle[]) if (v(m) === 0) f(`${m} sem volume`);
      // equilíbrio empurrar/puxar e anterior/posterior. Com o peito como prioridade (e as costas não),
      // aceita-se mais peito, mas nunca menos de 0,6 × em costas.
      const fv = (m: Muscle) => frac[m] ?? 0;
      const pull = a.priorities.includes('Peito') && !a.priorities.includes('Costas') ? 0.6 : 0.8;
      if (fv('Costas') < pull * fv('Peito')) f(`costas ${fv('Costas')} < ${pull} × peito ${fv('Peito')}`);
      if (fv('Isquiotibiais') < 0.5 * fv('Quadríceps')) f(`isquios ${fv('Isquiotibiais')} < 0,5 × quads ${fv('Quadríceps')}`);
      // volume declarado = soma das séries
      for (const [m, x] of Object.entries(p.volume)) if (x !== vol[m as Muscle]) f(`volume declarado ${m}`);
    }
    expect(n).toBeGreaterThan(10000);
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.DUMP) {
      const kinds = new Map<string, { n: number; ex: string }>();
      for (const x of fails) {
        const k = x.split(': ').slice(1).join(': ').replace(/[0-9,]+/g, '#').replace(/(Upper|Lower|Full body|Push|Pull|Legs)( [ABC])?/g, 'DIA');
        const c = kinds.get(k) ?? { n: 0, ex: x }; c.n++; kinds.set(k, c);
      }
      console.log([...kinds].sort((a, b) => b[1].n - a[1].n).map(([k, c]) => `${c.n}\t${k}\t${c.ex}`).join('\n'));
    }
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.ALL) (globalThis as any).process.stdout.write(fails.join("\n") + "\n");
    expect(fails.slice(0, 25), `${fails.length} falhas`).toEqual([]);
  });
});
