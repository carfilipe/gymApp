import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../db/seed';
import type { SetEntry } from '../db/types';
import { BODY_FACTOR, effKg, usesBodyweight, validBodyweight, withBody } from './bodyweight';
import { e1rmReliable, isRepRecord } from './progression';
import { records, volume } from './stats';

const set = (p: Partial<SetEntry>): SetEntry => ({ id: Math.random().toString(), sessionId: 's', exerciseId: 'elevacoes', setIndex: 0,
  kind: 'work', kg: 0, reps: 8, rir: 2, doneAt: 1, ...p });

describe('peso corporal', () => {
  it('todos os exercícios com fração existem na biblioteca e são de peso corporal', () => {
    const lib = new Map(LIBRARY.map(e => [e.id, e]));
    for (const [id, f] of Object.entries(BODY_FACTOR)) {
      expect(lib.get(id)?.equipment, id).toBe('Peso corporal');
      expect(f).toBeGreaterThan(0); expect(f).toBeLessThanOrEqual(1);
    }
  });
  it('carga efetiva = lastro + fração do peso corporal guardado na série', () => {
    expect(effKg(set({ kg: 10, bodyKg: 80 }))).toBe(90);
    expect(effKg(set({ exerciseId: 'flexoes', kg: 0, bodyKg: 80 }))).toBeCloseTo(52);
    // série antiga (sem bodyKg) e exercícios fora da lista: só o kg registado
    expect(effKg(set({ kg: 10 }))).toBe(10);
    expect(effKg(set({ exerciseId: 'supino-barra', kg: 80, bodyKg: 80 }))).toBe(80);
    expect(usesBodyweight('prancha')).toBe(false);
  });
  it('elevações sem lastro passam a ter e1RM, volume e recordes', () => {
    const s = [set({ kg: 0, reps: 8, bodyKg: 80 }), set({ kg: 10, reps: 5, bodyKg: 80 })];
    expect(volume(s)).toBe(80 * 8 + 90 * 5);
    expect(records(s).heaviest).toBe(90);
    expect(records(s).bestE1rm).toBeGreaterThan(90);
    expect(e1rmReliable(withBody(s[0]))).toBe(true);
    expect(isRepRecord(withBody(set({ kg: 5, reps: 8, bodyKg: 80 })), s.map(withBody))).toBe(true);
  });
  it('limites do peso corporal', () => {
    expect(validBodyweight(78.5)).toBe(true);
    expect(validBodyweight(7.85)).toBe(false);
    expect(validBodyweight(785)).toBe(false);
    expect(validBodyweight(NaN)).toBe(false);
  });
});
