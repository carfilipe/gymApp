import { describe, expect, it } from 'vitest';
import type { SetEntry } from '../db/types';
import { e1rmSeries, mesoWeek, records, setsPerMuscle, volume, weekStart, DAY } from './stats';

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
