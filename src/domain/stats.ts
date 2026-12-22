import type { Exercise, Muscle, Session, SetEntry } from '../db/types';
import { e1rm } from './progression';

export const DAY = 86_400_000;

/** Início da semana (segunda-feira, 00:00 hora local). */
export function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

export const workSets = (sets: SetEntry[]) => sets.filter(s => s.kind === 'work' && s.reps > 0);

export const volume = (sets: SetEntry[]) => workSets(sets).reduce((a, s) => a + s.kg * s.reps, 0);

export interface SessionPoint { sessionId: string; t: number; bestE1rm: number; topKg: number; bestSet: SetEntry }

/** Melhor e1RM por sessão para um exercício, ordenado no tempo. */
export function e1rmSeries(sets: SetEntry[]): SessionPoint[] {
  const by = new Map<string, SessionPoint>();
  for (const s of workSets(sets)) {
    const v = e1rm(s.kg, s.reps, s.rir);
    const p = by.get(s.sessionId);
    if (!p) by.set(s.sessionId, { sessionId: s.sessionId, t: s.doneAt, bestE1rm: v, topKg: s.kg, bestSet: s });
    else {
      p.t = Math.min(p.t, s.doneAt);
      p.topKg = Math.max(p.topKg, s.kg);
      if (v > p.bestE1rm) { p.bestE1rm = v; p.bestSet = s; }
    }
  }
  return [...by.values()].sort((a, b) => a.t - b.t);
}

export interface Records { bestE1rm: number; bestE1rmSet?: SetEntry; heaviest: number; mostReps: number; totalSets: number }

export function records(sets: SetEntry[]): Records {
  const r: Records = { bestE1rm: 0, heaviest: 0, mostReps: 0, totalSets: 0 };
  for (const s of workSets(sets)) {
    r.totalSets++;
    const v = e1rm(s.kg, s.reps, s.rir);
    if (v > r.bestE1rm) { r.bestE1rm = v; r.bestE1rmSet = s; }
    r.heaviest = Math.max(r.heaviest, s.kg);
    r.mostReps = Math.max(r.mostReps, s.reps);
  }
  return r;
}

/**
 * Séries de trabalho por grupo muscular (principal), numa janela temporal. Aquecimentos e séries a 0 reps não contam.
 * (Não se filtra por RIR: o botão "4+" grava 4, por isso um filtro "RIR > 4" nunca excluía nada.)
 */
export function setsPerMuscle(sets: SetEntry[], exercises: Exercise[], from: number, to: number): Map<Muscle, number> {
  const m = new Map(exercises.map(e => [e.id, e.muscle]));
  const out = new Map<Muscle, number>();
  for (const s of workSets(sets)) {
    if (s.doneAt < from || s.doneAt >= to) continue;
    const mu = m.get(s.exerciseId);
    if (mu) out.set(mu, (out.get(mu) ?? 0) + 1);
  }
  return out;
}

/** Sessões concluídas por semana, das últimas `n` semanas (mais antiga primeiro). */
export function sessionsPerWeek(sessions: Session[], now: number, n: number): { week: number; count: number }[] {
  const cur = weekStart(now);
  const weeks = Array.from({ length: n }, (_, i) => ({ week: cur - (n - 1 - i) * 7 * DAY, count: 0 }));
  for (const s of sessions) {
    if (!s.endedAt) continue;
    const w = weekStart(s.startedAt);
    const slot = weeks.find(x => x.week === w);
    if (slot) slot.count++;
  }
  return weeks;
}

/** Semana atual do mesociclo (1-based), cíclica. */
export function mesoWeek(startedAt: number, weeks: number, now: number): number {
  // round, não floor: entre semanas com mudança de hora a diferença é n semanas ± 1 h.
  const diff = Math.round((weekStart(now) - weekStart(startedAt)) / (7 * DAY));
  return weeks > 0 ? (((diff % weeks) + weeks) % weeks) + 1 : diff + 1;
}
