import type { SetEntry } from '../db/types';

/**
 * Fração do peso corporal deslocada em cada exercício de peso corporal (estimativas usuais na literatura
 * de biomecânica; servem para e1RM, volume e recordes compararem séries com lastro diferente).
 * Só entram exercícios em que o corpo é a carga principal e se pode acrescentar lastro.
 * Abdominais, prancha, nordic, hiperextensões, etc. ficam de fora: a carga útil não é o peso corporal.
 */
export const BODY_FACTOR: Record<string, number> = {
  elevacoes: 1,
  'elevacoes-supinadas': 1,
  dips: 1,
  'dips-banco': 0.7,
  flexoes: 0.65,
  'remada-invertida': 0.6
};

export const bodyFactor = (exerciseId: string): number => BODY_FACTOR[exerciseId] ?? 0;
export const usesBodyweight = (exerciseId: string): boolean => bodyFactor(exerciseId) > 0;

/** Carga efetiva de uma série: lastro registado (kg) + fração do peso corporal guardado na série. */
export const effKg = (s: Pick<SetEntry, 'exerciseId' | 'kg'> & { bodyKg?: number }): number =>
  s.kg + (s.bodyKg && s.bodyKg > 0 ? s.bodyKg * bodyFactor(s.exerciseId) : 0);

/** A mesma série com `kg` = carga efetiva (para e1RM, recordes e volume). */
export const withBody = <T extends Pick<SetEntry, 'exerciseId' | 'kg'> & { bodyKg?: number }>(s: T): T =>
  (s.bodyKg ? { ...s, kg: effKg(s) } : s);

/** Peso corporal plausível (kg). */
export const validBodyweight = (kg: number) => Number.isFinite(kg) && kg >= 30 && kg <= 250;
