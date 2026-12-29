import { describe, expect, it } from 'vitest';
import { warmupRamp } from './warmup';

describe('rampa de aquecimento', () => {
  it('barra: barra × 10 e passos a 50/70/85 % em múltiplos de 2,5', () => {
    expect(warmupRamp(100, 'Barra', 2.5)).toEqual([
      { kg: 20, reps: 10 }, { kg: 50, reps: 5 }, { kg: 70, reps: 3 }, { kg: 85, reps: 1 }
    ]);
    for (const s of warmupRamp(83, 'Barra', 2.5)) expect((s.kg / 2.5) % 1).toBeCloseTo(0, 6);
  });
  it('carga sempre crescente e abaixo da de trabalho', () => {
    for (const w of [22.5, 30, 45, 60, 140, 200]) {
      const r = warmupRamp(w, 'Barra', 2.5);
      r.forEach((s, i) => { expect(s.kg).toBeLessThan(w); if (i) expect(s.kg).toBeGreaterThan(r[i - 1].kg); });
    }
  });
  it('carga ≤ barra: sem rampa', () => expect(warmupRamp(20, 'Barra', 2.5)).toEqual([]));
  it('halteres/máquina: 2 passos arredondados ao incremento', () => {
    expect(warmupRamp(80, 'Máquina', 5)).toEqual([{ kg: 40, reps: 8 }, { kg: 60, reps: 3 }]);
  });
  it('cargas leves sem barra não têm rampa', () => expect(warmupRamp(12, 'Halteres', 2)).toEqual([]));
  it('valores inválidos', () => { expect(warmupRamp(0, 'Barra', 2.5)).toEqual([]); expect(warmupRamp(NaN, 'Cabo', 2.5)).toEqual([]); });
});
