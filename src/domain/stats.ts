import type { Exercise, Muscle, Session, SetEntry } from '../db/types';
import { e1rm } from './progression';
import { effKg } from './bodyweight';
import { EXERCISE_INFO } from './exerciseInfo';
import { EXTRA_INFO } from './libraryExtra';

export const DAY = 86_400_000;

/** Início da semana (segunda-feira, 00:00 hora local). */
export function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

/** Início da semana `k` semanas antes da de `t` (0 = a própria). Robusto à mudança de hora: não subtrai 7 × 24 h às cegas. */
export const weeksBefore = (t: number, k: number) => weekStart(weekStart(t) - k * 7 * DAY + 3 * DAY);

export const workSets = (sets: SetEntry[]) => sets.filter(s => s.kind === 'work' && s.reps > 0);

/** Volume (kg × reps). Em peso corporal conta a carga efetiva (lastro + fração do peso corporal). */
export const volume = (sets: SetEntry[]) => workSets(sets).reduce((a, s) => a + effKg(s) * s.reps, 0);

export interface SessionPoint { sessionId: string; t: number; bestE1rm: number; topKg: number; bestSet: SetEntry }

/** Melhor e1RM por sessão para um exercício, ordenado no tempo. */
export function e1rmSeries(sets: SetEntry[]): SessionPoint[] {
  const by = new Map<string, SessionPoint>();
  for (const s of workSets(sets)) {
    const kg = effKg(s);
    const v = e1rm(kg, s.reps, s.rir);
    const p = by.get(s.sessionId);
    if (!p) by.set(s.sessionId, { sessionId: s.sessionId, t: s.doneAt, bestE1rm: v, topKg: kg, bestSet: s });
    else {
      p.t = Math.min(p.t, s.doneAt);
      p.topKg = Math.max(p.topKg, kg);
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
    const kg = effKg(s);
    const v = e1rm(kg, s.reps, s.rir);
    if (v > r.bestE1rm) { r.bestE1rm = v; r.bestE1rmSet = s; }
    r.heaviest = Math.max(r.heaviest, kg);
    r.mostReps = Math.max(r.mostReps, s.reps);
  }
  return r;
}

/** Peso de uma série nos músculos secundários (volume fracionado). */
export const SECONDARY_WEIGHT = 0.5;

/** Músculos secundários de um exercício: os do utilizador (exercício próprio) ou os do guia da biblioteca. */
export const secondaryOf = (e: Pick<Exercise, 'id' | 'secondary'>): Muscle[] =>
  e.secondary ?? (EXERCISE_INFO[e.id] ?? EXTRA_INFO[e.id])?.secondary ?? [];

/**
 * Séries de trabalho por grupo muscular numa janela temporal, em volume fracionado: 1 no músculo principal,
 * 0,5 em cada secundário (ex.: supino → peito 1, tríceps 0,5, ombros 0,5). Aquecimentos e séries a 0 reps não contam.
 * Com `fractional: false` conta só o principal.
 * (Não se filtra por RIR: o botão "4+" grava 4, por isso um filtro "RIR > 4" nunca excluía nada.)
 */
export function setsPerMuscle(sets: SetEntry[], exercises: Exercise[], from: number, to: number, fractional = true): Map<Muscle, number> {
  const m = new Map(exercises.map(e => [e.id, { main: e.muscle, sec: fractional ? secondaryOf(e).filter(x => x !== e.muscle) : [] }]));
  const out = new Map<Muscle, number>();
  const add = (mu: Muscle, v: number) => out.set(mu, (out.get(mu) ?? 0) + v);
  for (const s of workSets(sets)) {
    if (s.doneAt < from || s.doneAt >= to) continue;
    const e = m.get(s.exerciseId);
    if (!e) continue;
    add(e.main, 1);
    for (const x of new Set(e.sec)) add(x, SECONDARY_WEIGHT);
  }
  return out;
}

/** Séries (fracionadas) de um músculo por semana, das últimas `n` semanas (mais antiga primeiro). */
export function weeklyMuscleSets(sets: SetEntry[], exercises: Exercise[], muscle: Muscle, now: number, n: number): { week: number; sets: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const week = weeksBefore(now, n - 1 - i);
    const end = weeksBefore(now, n - 2 - i);
    return { week, sets: setsPerMuscle(sets, exercises, week, end).get(muscle) ?? 0 };
  });
}

/** Sessões concluídas por semana, das últimas `n` semanas (mais antiga primeiro). */
export function sessionsPerWeek(sessions: Session[], now: number, n: number): { week: number; count: number }[] {
  const weeks = Array.from({ length: n }, (_, i) => ({ week: weeksBefore(now, n - 1 - i), count: 0 }));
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

/**
 * Semana atual do mesociclo (1-based, cíclica) contada pelas semanas COM TREINO desde o início do plano:
 * uma semana de férias não faz avançar o bloco nem "salta" o deload. A semana corrente é sempre a seguinte
 * às semanas já treinadas (treinar hoje não a faz avançar).
 * @param sessionStarts inícios das sessões concluídas deste plano
 */
export function trainedMesoWeek(startedAt: number, weeks: number, sessionStarts: number[], now: number): number {
  const from = weekStart(startedAt), cur = weekStart(now);
  const trained = new Set<number>();
  for (const t of sessionStarts) {
    const w = weekStart(t);
    if (w >= from && w < cur) trained.add(w);
  }
  const n = trained.size;
  return weeks > 0 ? (n % weeks) + 1 : n + 1;
}
