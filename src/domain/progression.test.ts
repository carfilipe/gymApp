import { describe, expect, it } from 'vitest';
import { e1rm, suggestNext } from './progression';

const t = { sets: 3, repMin: 8, repMax: 10, rirTarget: 1 };

describe('suggestNext', () => {
  it('sem histórico pede carga inicial', () => {
    expect(suggestNext([], t, 2).reason).toBe('sem-historico');
  });
  it('sobe carga quando todas as séries chegam ao topo', () => {
    const s = suggestNext([{ kg: 34, reps: 10, rir: 1 }, { kg: 34, reps: 10, rir: 1 }, { kg: 34, reps: 10, rir: 0 }], t, 2);
    expect(s).toMatchObject({ kg: 36, reps: 8, reason: 'subir-carga' });
  });
  it('não sobe se faltou uma série', () => {
    const s = suggestNext([{ kg: 34, reps: 10, rir: 1 }, { kg: 34, reps: 10, rir: 1 }], t, 2);
    expect(s.reason).toBe('mais-reps');
  });
  it('procura +1 rep sobre a pior série', () => {
    const s = suggestNext([{ kg: 34, reps: 10, rir: 1 }, { kg: 34, reps: 9, rir: 1 }, { kg: 34, reps: 8, rir: 0 }], t, 2);
    expect(s).toMatchObject({ kg: 34, reps: 9, reason: 'mais-reps' });
  });
  it('assinala abaixo da gama', () => {
    const s = suggestNext([{ kg: 40, reps: 7, rir: 0 }, { kg: 40, reps: 6, rir: 0 }, { kg: 40, reps: 6, rir: 0 }], t, 2);
    expect(s).toMatchObject({ kg: 40, reason: 'abaixo-da-gama' });
  });
  it('usa só a carga de topo (back-off sets não contam)', () => {
    const s = suggestNext([{ kg: 100, reps: 10, rir: 1 }, { kg: 100, reps: 10, rir: 1 }, { kg: 100, reps: 10, rir: 1 }, { kg: 80, reps: 12, rir: 1 }], t, 2.5);
    expect(s.kg).toBe(102.5);
  });
  it('incremento 0 (peso corporal) nunca sobe carga', () => {
    const s = suggestNext([{ kg: 0, reps: 10, rir: 1 }, { kg: 0, reps: 10, rir: 1 }, { kg: 0, reps: 10, rir: 1 }], t, 0);
    expect(s.reason).toBe('mais-reps');
  });
});

describe('e1rm', () => {
  it('1 rep até à falha = carga', () => expect(e1rm(100, 1, 0)).toBe(100));
  it('Epley com RIR', () => expect(e1rm(100, 8, 2)).toBeCloseTo(133.33, 1));
  it('valores inválidos dão 0', () => expect(e1rm(0, 5)).toBe(0));
});

import { deloadSets, isDeloadWeek, isRecord } from './progression';

describe('recordes e deload', () => {
  it('recorde só acima do melhor anterior', () => {
    expect(isRecord({ kg: 100, reps: 6, rir: 1 }, 120)).toBe(true);
    expect(isRecord({ kg: 100, reps: 5, rir: 0 }, 116.7)).toBe(false);
    expect(isRecord({ kg: 0, reps: 10, rir: 0 }, 0)).toBe(false);
  });
  it('deload é a última semana de um mesociclo > 2 semanas', () => {
    expect(isDeloadWeek(5, 5)).toBe(true);
    expect(isDeloadWeek(4, 5)).toBe(false);
    expect(isDeloadWeek(2, 2)).toBe(false);
  });
  it('deload corta séries para metade (mín. 1)', () => {
    expect(deloadSets(4)).toBe(2);
    expect(deloadSets(3)).toBe(2);
    expect(deloadSets(1)).toBe(1);
  });
  it('ao subir, a carga sobe sempre e fica num múltiplo de meio incremento', () => {
    for (const top of [33.3, 40, 41.25, 99.9]) {
      const sets = [1, 2, 3].map(() => ({ kg: top, reps: 12, rir: 1 }));
      const s = suggestNext(sets, { sets: 3, repMin: 8, repMax: 12, rirTarget: 1 }, 2.5);
      expect(s.kg!).toBeGreaterThan(top);
      expect((s.kg! / 1.25) % 1).toBeCloseTo(0, 6);
    }
  });
});
