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

import { deloadSets, e1rmReliable, isDeloadWeek, isRecord, isRepRecord } from './progression';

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

describe('progressão com RIR e estagnação', () => {
  const T = { sets: 3, repMin: 8, repMax: 12, rirTarget: 2 };
  const x3 = (kg: number, reps: number, rir: number | null) => [1, 2, 3].map(() => ({ kg, reps, rir }));

  it('topo da gama mas muito mais perto da falha do que o alvo → consolida a carga', () => {
    const s = suggestNext(x3(60, 12, 0), T, 2.5);
    expect(s).toMatchObject({ kg: 60, reason: 'consolidar' });
  });
  it('topo da gama a RIR alvo − 1 ainda sobe', () => {
    expect(suggestNext(x3(60, 12, 1), T, 2.5)).toMatchObject({ kg: 62.5, reason: 'subir-carga' });
  });
  it('topo da gama sem RIR registado sobe (só reps contam)', () => {
    expect(suggestNext(x3(60, 12, null), T, 2.5).reason).toBe('subir-carga');
  });
  it('séries claramente fáceis (RIR ≥ alvo + 2) sobem já, sem chegar ao topo', () => {
    expect(suggestNext(x3(60, 9, 4), T, 2.5)).toMatchObject({ kg: 62.5, reps: 8, reason: 'facil' });
  });
  it('fácil só com RIR registado em todas as séries', () => {
    const s = suggestNext([{ kg: 60, reps: 9, rir: 4 }, { kg: 60, reps: 9, rir: null }, { kg: 60, reps: 9, rir: 4 }], T, 2.5);
    expect(s.reason).toBe('mais-reps');
  });
  it('duas sessões abaixo da gama com a mesma carga → sugere −10 % sem a aplicar', () => {
    const s = suggestNext(x3(100, 6, 0), T, 2.5, x3(100, 7, 0));
    expect(s.reason).toBe('estagnacao');
    expect(s.kg).toBe(100);
    expect(s.lighterKg).toBe(90);
    expect(s.text).toContain('90 kg');
  });
  it('carga reduzida fica num múltiplo de meio incremento', () => {
    const s = suggestNext(x3(37.5, 6, 0), T, 2.5, x3(37.5, 6, 0));
    expect((s.lighterKg! / 1.25) % 1).toBeCloseTo(0, 6);
    expect(s.lighterKg!).toBeLessThan(37.5);
  });
  it('não é estagnação se a sessão anterior foi com outra carga ou dentro da gama', () => {
    expect(suggestNext(x3(100, 6, 0), T, 2.5, x3(97.5, 6, 0)).reason).toBe('abaixo-da-gama');
    expect(suggestNext(x3(100, 6, 0), T, 2.5, x3(100, 9, 1)).reason).toBe('abaixo-da-gama');
  });
  it('peso corporal (0 kg) nunca sugere baixar carga', () => {
    expect(suggestNext(x3(0, 6, 0), T, 0, x3(0, 6, 0)).reason).toBe('abaixo-da-gama');
  });
});

describe('recordes fiáveis', () => {
  it('e1RM só é fiável até 12 reps até à falha', () => {
    expect(e1rmReliable({ kg: 50, reps: 10, rir: 2 })).toBe(true);
    expect(e1rmReliable({ kg: 20, reps: 15, rir: 1 })).toBe(false);
    expect(e1rmReliable({ kg: 50, reps: 10, rir: 4 })).toBe(false);
  });
  it('série de isolamento com muitas reps não dá recorde de e1RM', () => {
    expect(isRecord({ kg: 20, reps: 15, rir: 1 }, 10)).toBe(false);
  });
  it('recorde de repetições: mais carga com as mesmas ou mais reps do que alguma vez', () => {
    const prev = [{ kg: 80, reps: 8, rir: 2 }, { kg: 85, reps: 5, rir: 1 }];
    expect(isRepRecord({ kg: 82.5, reps: 8, rir: 1 }, prev)).toBe(true);
    expect(isRepRecord({ kg: 80, reps: 9, rir: 1 }, prev)).toBe(true);
    expect(isRepRecord({ kg: 85, reps: 5, rir: 1 }, prev)).toBe(false);
    expect(isRepRecord({ kg: 82.5, reps: 5, rir: 1 }, prev)).toBe(false);
    expect(isRepRecord({ kg: 100, reps: 1, rir: 0 }, [])).toBe(false);
    expect(isRepRecord({ kg: 0, reps: 20, rir: 0 }, [{ kg: 0, reps: 10, rir: 0 }])).toBe(false);
  });
});
