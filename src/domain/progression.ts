/**
 * Regras de progressão (funções puras, testadas em progression.test.ts).
 *
 * Modelo: dupla progressão com RIR.
 *  - Trabalha-se numa gama de repetições [repMin, repMax] com um RIR alvo.
 *  - Quando TODAS as séries de trabalho da última sessão chegam a repMax
 *    com a mesma carga, sobe-se a carga pelo incremento do exercício.
 *  - Se alguma série ficou abaixo de repMin, mantém-se a carga e assinala-se.
 *  - Caso contrário mantém-se a carga e procura-se +1 repetição.
 */

export interface LoggedSet { kg: number; reps: number; rir: number | null }

export interface SlotTarget { sets: number; repMin: number; repMax: number; rirTarget: number }

export type SuggestionReason = 'sem-historico' | 'subir-carga' | 'mais-reps' | 'abaixo-da-gama';

export interface Suggestion { kg: number | null; reps: number; reason: SuggestionReason; text: string }

const round = (x: number, step: number) => (step > 0 ? Math.round(x / step) * step : x);
const fmtKg = (kg: number) => `${Number(kg.toFixed(2)).toString().replace('.', ',')} kg`;

export function suggestNext(last: LoggedSet[], target: SlotTarget, increment: number): Suggestion {
  const work = last.filter(s => s.reps > 0);
  if (work.length === 0) {
    return { kg: null, reps: target.repMin, reason: 'sem-historico',
      text: `Primeira vez: escolhe uma carga para ${target.repMin}–${target.repMax} reps a RIR ${target.rirTarget}.` };
  }
  const top = Math.max(...work.map(s => s.kg));
  const atTop = work.filter(s => s.kg === top);
  const completedAll = atTop.length >= target.sets && atTop.every(s => s.reps >= target.repMax);

  if (completedAll && increment > 0) {
    const step = increment / 2 || 0.5;
    const kg = Math.max(round(top + increment, step), Math.ceil((top + 1e-9) / step) * step);
    return { kg, reps: target.repMin, reason: 'subir-carga',
      text: `Topo da gama atingido em todas as séries — sobe para ${fmtKg(kg)}.` };
  }
  if (atTop.some(s => s.reps < target.repMin)) {
    return { kg: top, reps: target.repMin, reason: 'abaixo-da-gama',
      text: `Última sessão abaixo de ${target.repMin} reps — mantém ${fmtKg(top)} e consolida.` };
  }
  const minReps = Math.min(...atTop.map(s => s.reps));
  const reps = Math.min(target.repMax, minReps + 1);
  return { kg: top, reps, reason: 'mais-reps', text: `Mantém ${fmtKg(top)} e procura ${reps} reps.` };
}

/**
 * 1RM estimado (Epley ajustado ao RIR): kg × (1 + (reps + RIR) / 30).
 * Acima de ~12 repetições até à falha a estimativa perde precisão; é indicador de tendência, não um teste.
 */
export function e1rm(kg: number, reps: number, rir: number | null = 0): number {
  if (kg <= 0 || reps <= 0) return 0;
  const r = reps + Math.max(0, rir ?? 0);
  return r === 1 ? kg : kg * (1 + r / 30);
}

/** Uma série é recorde se o e1RM supera o melhor anterior (com margem para ruído de arredondamento). */
export function isRecord(set: LoggedSet, previousBestE1rm: number): boolean {
  const v = e1rm(set.kg, set.reps, set.rir);
  return v > 0 && v > previousBestE1rm + 0.05;
}

/** Semana de deload: a última do mesociclo (só se o mesociclo tiver mais de 2 semanas). */
export const isDeloadWeek = (week: number, weeks: number) => weeks > 2 && week === weeks;

/** Séries alvo ajustadas ao deload (metade, mínimo 1). */
export const deloadSets = (sets: number) => Math.max(1, Math.ceil(sets / 2));
