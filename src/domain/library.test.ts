import { describe, expect, it } from 'vitest';
import { LIBRARY_IDS } from '../db/seed';
import { MUSCLES } from '../db/types';
import { infoFor } from './exerciseInfo';
import { EXTRA } from './libraryExtra';

describe('biblioteca de exercícios', () => {
  it('tem mais de 100 exercícios com ids únicos', () => {
    expect(LIBRARY_IDS.length).toBeGreaterThan(100);
    expect(new Set(LIBRARY_IDS).size).toBe(LIBRARY_IDS.length);
  });
  it('todos têm guia técnico completo', () => {
    for (const id of LIBRARY_IDS) {
      const i = infoFor(id);
      expect(i, id).toBeDefined();
      expect(i!.steps.length, id).toBeGreaterThanOrEqual(3);
      expect(i!.mistakes.length, id).toBeGreaterThanOrEqual(1);
      for (const m of i!.secondary) expect(MUSCLES, `${id}:${m}`).toContain(m);
    }
  });
  it('músculos secundários não repetem o principal', () => {
    for (const [id, , muscle, , , secondary] of EXTRA) expect(secondary, id).not.toContain(muscle);
  });
});
