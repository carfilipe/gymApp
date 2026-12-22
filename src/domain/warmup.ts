import type { Equipment } from '../db/types';

export interface WarmupStep { kg: number; reps: number }

/**
 * Rampa de aquecimento para a primeira série de trabalho (lógica pura, testada em warmup.test.ts).
 * Barra/Smith: barra × 10, ~50 % × 5, ~70 % × 3, ~85 % × 1 — cargas em múltiplos de 2,5 kg (discos de 1,25 por lado).
 * Halteres/máquina/cabo: ~50 % × 8 e ~75 % × 3, arredondado ao incremento do exercício.
 * Só passos estritamente acima do anterior e abaixo da carga de trabalho; cargas baixas → rampa curta ou nenhuma.
 * Objetivo: preparar a técnica e a carga com pouca fadiga (poucas reps nos passos pesados).
 */
export function warmupRamp(workKg: number, equipment: Equipment, increment: number, bar = 20): WarmupStep[] {
  if (!Number.isFinite(workKg) || workKg <= 0) return [];
  const barbell = equipment === 'Barra' || equipment === 'Smith';
  const step = barbell ? 2.5 : increment > 0 ? increment : 1;
  const round = (x: number) => Math.round(x / step) * step;
  const plan: [number, number][] = barbell ? [[0.5, 5], [0.7, 3], [0.85, 1]] : [[0.5, 8], [0.75, 3]];
  const out: WarmupStep[] = [];
  if (barbell) {
    if (workKg <= bar) return [];
    out.push({ kg: bar, reps: 10 });
  }
  for (const [pct, reps] of plan) {
    const kg = Number(round(workKg * pct).toFixed(2));
    const prev = out[out.length - 1]?.kg ?? 0;
    if (kg > prev && kg < workKg && (!barbell || kg > bar)) out.push({ kg, reps });
  }
  // Cargas leves (ex.: elevações laterais com 8 kg) não precisam de rampa.
  if (!barbell && workKg < 20) return [];
  return out;
}
