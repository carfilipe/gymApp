/**
 * Regras de progressão (funções puras, testadas em progression.test.ts).
 *
 * Modelo: dupla progressão afinada pelo RIR.
 *  - Trabalha-se numa gama de repetições [repMin, repMax] com um RIR alvo.
 *  - Quando TODAS as séries de trabalho da última sessão chegam a repMax com a mesma carga,
 *    sobe-se a carga pelo incremento do exercício — exceto se foram feitas bem mais perto da falha
 *    do que o alvo (RIR < alvo − 1): aí consolida-se a carga até sair ao RIR alvo.
 *  - Se as séries ficaram claramente fáceis (RIR ≥ alvo + 2 em todas, sem chegar ao topo), sobe-se já a carga.
 *  - Se alguma série ficou abaixo de repMin, mantém-se a carga e assinala-se; se isso acontece em duas
 *    sessões seguidas com a mesma carga, sugere-se baixar ~10 % (só sugestão: nunca aplicada sozinha).
 *  - Caso contrário mantém-se a carga e procura-se +1 repetição.
 * O RIR só conta quando foi registado (null = não registado → só reps e carga).
 */

export interface LoggedSet { kg: number; reps: number; rir: number | null }

export interface SlotTarget { sets: number; repMin: number; repMax: number; rirTarget: number }

export type SuggestionReason = 'sem-historico' | 'subir-carga' | 'facil' | 'consolidar' | 'mais-reps' | 'abaixo-da-gama' | 'estagnacao';

export interface Suggestion {
  /** Carga a usar (pré-preenchida). Em estagnação é a carga atual; a redução vem em `lighterKg`. */
  kg: number | null;
  reps: number;
  reason: SuggestionReason;
  text: string;
  /** Só em estagnação: carga mais leve proposta (o utilizador escolhe se a usa). */
  lighterKg?: number;
}

const round = (x: number, step: number) => (step > 0 ? Math.round(x / step) * step : x);
const fmtKg = (kg: number) => `${Number(kg.toFixed(2)).toString().replace('.', ',')} kg`;

/** Séries de trabalho à carga de topo da sessão. */
function topSets(sets: LoggedSet[]) {
  const work = sets.filter(s => s.reps > 0);
  if (!work.length) return null;
  const top = Math.max(...work.map(s => s.kg));
  return { top, atTop: work.filter(s => s.kg === top) };
}

/**
 * @param last séries da última sessão (fora de deload) deste exercício
 * @param previous séries da sessão anterior a essa (para detetar estagnação)
 */
export function suggestNext(last: LoggedSet[], target: SlotTarget, increment: number, previous: LoggedSet[] = []): Suggestion {
  const cur = topSets(last);
  if (!cur) {
    return { kg: null, reps: target.repMin, reason: 'sem-historico',
      text: `Primeira vez: escolhe uma carga para ${target.repMin}–${target.repMax} reps a RIR ${target.rirTarget}.` };
  }
  const { top, atTop } = cur;
  const step = increment / 2 || 0.5;
  const up = () => Math.max(round(top + increment, step), Math.ceil((top + 1e-9) / step) * step);
  const rirs = atTop.map(s => s.rir).filter((r): r is number => r != null);
  const allRir = rirs.length === atTop.length && rirs.length > 0;
  const completedAll = atTop.length >= target.sets && atTop.every(s => s.reps >= target.repMax);
  const below = atTop.some(s => s.reps < target.repMin);

  if (completedAll && increment > 0) {
    // Mais de metade das séries de topo bem mais perto da falha do que o alvo → consolidar.
    const tooHard = rirs.filter(r => r < target.rirTarget - 1).length * 2 > atTop.length;
    if (tooHard) {
      return { kg: top, reps: target.repMax, reason: 'consolidar',
        text: `Topo da gama, mas mais perto da falha do que o RIR ${target.rirTarget} — mantém ${fmtKg(top)} até saírem ${target.repMax} reps a RIR ${target.rirTarget}.` };
    }
    const kg = up();
    return { kg, reps: target.repMin, reason: 'subir-carga', text: `Topo da gama atingido em todas as séries — sobe para ${fmtKg(kg)}.` };
  }
  if (!below && increment > 0 && atTop.length >= target.sets && allRir && rirs.every(r => r >= target.rirTarget + 2)) {
    const kg = up();
    return { kg, reps: target.repMin, reason: 'facil',
      text: `Séries fáceis (RIR ${Math.min(...rirs)}+ com alvo ${target.rirTarget}) — sobe já para ${fmtKg(kg)}.` };
  }
  if (below) {
    const prev = topSets(previous);
    const stalled = prev && prev.top === top && prev.atTop.some(s => s.reps < target.repMin);
    if (stalled && top > 0) {
      const lighterKg = Math.max(step, round(top * 0.9, step || 0.5));
      if (lighterKg < top) {
        return { kg: top, reps: target.repMin, reason: 'estagnacao', lighterKg,
          text: `Duas sessões abaixo de ${target.repMin} reps com ${fmtKg(top)}. Sugestão: baixar para ${fmtKg(lighterKg)} (−10 %) e voltar a subir.` };
      }
    }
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

/** Reps até à falha (reps + RIR) acima das quais o e1RM deixa de ser fiável para recordes. */
export const E1RM_MAX_REPS = 12;

/** O e1RM desta série é fiável? (Epley perde precisão acima de ~12 reps até à falha, e o RIR longe da falha é impreciso.) */
export const e1rmReliable = (s: LoggedSet) => s.kg > 0 && s.reps > 0 && s.reps + Math.max(0, s.rir ?? 0) <= E1RM_MAX_REPS;

/** Uma série é recorde de e1RM se é fiável e supera o melhor anterior (com margem para ruído de arredondamento). */
export function isRecord(set: LoggedSet, previousBestE1rm: number): boolean {
  if (!e1rmReliable(set)) return false;
  const v = e1rm(set.kg, set.reps, set.rir);
  return v > previousBestE1rm + 0.05;
}

/**
 * Recorde de repetições: nenhuma série anterior teve pelo menos esta carga com pelo menos estas reps
 * (ex.: 82,5 × 8 é recorde se nunca fizeste ≥ 82,5 kg com ≥ 8 reps). Exige histórico; peso corporal (0 kg) não conta.
 */
export function isRepRecord(set: LoggedSet, previous: LoggedSet[]): boolean {
  const prev = previous.filter(p => p.reps > 0);
  if (!prev.length || set.kg <= 0 || set.reps <= 0) return false;
  return !prev.some(p => p.kg >= set.kg && p.reps >= set.reps);
}

/** Semana de deload: a última do mesociclo (só se o mesociclo tiver mais de 2 semanas). */
export const isDeloadWeek = (week: number, weeks: number) => weeks > 2 && week === weeks;

/** Séries alvo ajustadas ao deload (metade, mínimo 1). */
export const deloadSets = (sets: number) => Math.max(1, Math.ceil(sets / 2));
