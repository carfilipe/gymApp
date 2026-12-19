import { describe, expect, it } from 'vitest';
import { fmtClock, fmtNum, parseNumber } from './format';

describe('format', () => {
  it('relógio', () => {
    expect(fmtClock(0)).toBe('0:00');
    expect(fmtClock(90)).toBe('1:30');
    expect(fmtClock(3725)).toBe('1:02:05');
    expect(fmtClock(-5)).toBe('0:00');
  });
  it('números em pt-PT', () => {
    expect(fmtNum(36.25, 2)).toBe('36,25');
    expect(fmtNum(36, 2)).toBe('36');
  });
});

describe('parseNumber (stepper)', () => {
  it('aceita vírgula e ponto', () => {
    expect(parseNumber('82,5')).toBe(82.5);
    expect(parseNumber('82.5')).toBe(82.5);
    expect(parseNumber(' 100 ')).toBe(100);
  });
  it('escrita a meio conta como o número já escrito', () => {
    expect(parseNumber('82,')).toBe(82);
    expect(parseNumber(',5')).toBe(0.5);
  });
  it('rejeita vazio, texto e abaixo do mínimo', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber(',')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('8x')).toBeNull();
    expect(parseNumber('-5')).toBeNull();
  });
  it('arredonda às casas pedidas', () => {
    expect(parseNumber('8,6', 0)).toBe(9);
    expect(parseNumber('1,256', 2)).toBe(1.26);
  });
});
