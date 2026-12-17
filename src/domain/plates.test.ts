import { describe, expect, it } from 'vitest';
import { platesFor } from './plates';

describe('platesFor', () => {
  it('100 kg = 25 + 15 por lado', () => expect(platesFor(100).perSide).toEqual([25, 15]));
  it('62,5 kg usa 1,25', () => expect(platesFor(62.5)).toMatchObject({ perSide: [20, 1.25], remainder: 0 }));
  it('carga ≤ barra não pede discos', () => expect(platesFor(20).perSide).toEqual([]));
  it('assinala o que falta quando não é exato', () => expect(platesFor(21).remainder).toBe(1));
  it('cargas altas', () => expect(platesFor(220).perSide).toEqual([25, 25, 25, 25]));
  it('valores inválidos não rebentam', () => expect(platesFor(NaN).perSide).toEqual([]));
});
