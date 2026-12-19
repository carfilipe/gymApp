import { describe, expect, it } from 'vitest';
import { inWorkout } from './pwaUpdate';

describe('atualização da app', () => {
  it('só adia no ecrã de treino', () => {
    expect(inWorkout('#/treino/abc')).toBe(true);
    expect(inWorkout('#/treino')).toBe(false);
    expect(inWorkout('#/hoje')).toBe(false);
    expect(inWorkout('')).toBe(false);
  });
});
