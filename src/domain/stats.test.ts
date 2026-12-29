import { describe, expect, it } from 'vitest';
import type { SetEntry } from '../db/types';
import { e1rmSeries, mesoWeek, records, sessionsPerWeek, setsPerMuscle, trainedMesoWeek, volume, weekStart, weeklyMuscleSets, weeksBefore, DAY } from './stats';

const set = (p: Partial<SetEntry>): SetEntry => ({ id: Math.random().toString(), sessionId: 's1', exerciseId: 'e', setIndex: 0,
  kind: 'work', kg: 100, reps: 5, rir: 0, doneAt: 1, ...p });

describe('stats', () => {
  it('aquecimentos não contam para volume nem recordes', () => {
    const s = [set({ kg: 60, reps: 10, kind: 'warmup' }), set({ kg: 100, reps: 5 })];
    expect(volume(s)).toBe(500);
    expect(records(s).totalSets).toBe(1);
  });
  it('série de e1RM agrupa por sessão', () => {
    const s = [set({ sessionId: 'a', doneAt: 10 }), set({ sessionId: 'a', kg: 110, doneAt: 11 }), set({ sessionId: 'b', doneAt: 20 })];
    const r = e1rmSeries(s);
    expect(r).toHaveLength(2);
    expect(r[0].topKg).toBe(110);
  });
  it('semana começa à segunda', () => {
    const wed = new Date(2026, 11, 16, 15).getTime();
    expect(new Date(weekStart(wed)).getDay()).toBe(1);
  });
  it('semana do mesociclo é cíclica', () => {
    const start = weekStart(new Date(2026, 0, 5).getTime());
    expect(mesoWeek(start, 5, start + 2 * 7 * DAY)).toBe(3);
    expect(mesoWeek(start, 5, start + 5 * 7 * DAY)).toBe(1);
  });
  it('séries por músculo contam RIR 4 ("4+") e ignoram aquecimentos', () => {
    const ex = [{ id: 'e', name: 'E', muscle: 'Peito' as const, equipment: 'Barra' as const, increment: 2.5 }];
    const m = setsPerMuscle([set({ rir: 4 }), set({ rir: null }), set({ kind: 'warmup' })], ex, 0, 10);
    expect(m.get('Peito')).toBe(2);
  });
});

describe('volume fracionado', () => {
  const lib = [
    { id: 'supino-barra', name: 'Supino', muscle: 'Peito' as const, equipment: 'Barra' as const, increment: 2.5 },
    { id: 'meu', name: 'Meu', muscle: 'Costas' as const, equipment: 'Cabo' as const, increment: 2.5, custom: 1 as const, secondary: ['Bíceps' as const, 'Costas' as const] }
  ];
  it('supino conta 1 no peito e 0,5 em tríceps e ombros', () => {
    const m = setsPerMuscle([set({ exerciseId: 'supino-barra' }), set({ exerciseId: 'supino-barra' })], lib, 0, 10);
    expect(m.get('Peito')).toBe(2);
    expect(m.get('Tríceps')).toBe(1);
    expect(m.get('Ombros')).toBe(1);
  });
  it('exercício próprio usa os secundários que o utilizador escolheu (sem contar o principal duas vezes)', () => {
    const m = setsPerMuscle([set({ exerciseId: 'meu' })], lib, 0, 10);
    expect(m.get('Costas')).toBe(1);
    expect(m.get('Bíceps')).toBe(0.5);
  });
  it('sem fracionado conta só o principal', () => {
    const m = setsPerMuscle([set({ exerciseId: 'supino-barra' })], lib, 0, 10, false);
    expect(m.get('Tríceps')).toBeUndefined();
  });
  it('séries de um músculo por semana, 8 semanas', () => {
    const now = new Date(2026, 11, 16, 12).getTime();
    const w = weeklyMuscleSets([set({ exerciseId: 'supino-barra', doneAt: now }), set({ exerciseId: 'supino-barra', doneAt: now - 7 * DAY })], lib, 'Tríceps', now, 8);
    expect(w).toHaveLength(8);
    expect(w[7].sets).toBe(0.5);
    expect(w[6].sets).toBe(0.5);
    expect(w.slice(0, 6).every(x => x.sets === 0)).toBe(true);
  });
});

describe('semanas e mudança de hora', () => {
  it('weeksBefore devolve sempre segundas-feiras, mesmo atravessando a mudança de hora', () => {
    const now = new Date(2026, 3, 8, 12).getTime(); // abril: atravessa o fim de março (hora de verão na Europa)
    for (let k = 0; k < 12; k++) {
      const d = new Date(weeksBefore(now, k));
      expect(d.getDay()).toBe(1);
      expect(d.getHours()).toBe(0);
    }
    expect(weeksBefore(now, -1) - weekStart(now)).toBeGreaterThan(6 * DAY);
  });
  it('sessões por semana contam a semana certa antes da mudança de hora', () => {
    const now = new Date(2026, 3, 8, 12).getTime();
    const before = new Date(2026, 2, 24, 18).getTime(); // terça antes da mudança
    const w = sessionsPerWeek([{ id: 'a', name: 'A', startedAt: before, endedAt: before + 1, exerciseOrder: [] }], now, 4);
    expect(w.reduce((t, x) => t + x.count, 0)).toBe(1);
  });
});

describe('mesociclo por semanas com treino', () => {
  const start = weekStart(new Date(2026, 0, 5).getTime());
  const wk = (k: number) => start + k * 7 * DAY + 2 * DAY; // quarta da semana k
  it('férias não fazem avançar o bloco', () => {
    // treinou nas semanas 0, 1, 4 (2 e 3 de férias); agora está na semana 5 do calendário
    expect(trainedMesoWeek(start, 5, [wk(0), wk(1), wk(4)], wk(5))).toBe(4);
    expect(mesoWeek(start, 5, wk(5))).toBe(1); // pelo calendário já tinha dado a volta
  });
  it('treinar esta semana não avança a semana atual; várias sessões na mesma semana contam uma vez', () => {
    expect(trainedMesoWeek(start, 5, [wk(0), wk(0), wk(1), wk(2)], wk(2))).toBe(3);
  });
  it('é cíclico e ignora sessões antes do início do plano', () => {
    expect(trainedMesoWeek(start, 4, [wk(-2), wk(0), wk(1), wk(2), wk(3)], wk(4))).toBe(1);
    expect(trainedMesoWeek(start, 4, [], wk(10))).toBe(1);
  });
});

