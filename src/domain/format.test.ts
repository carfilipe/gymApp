import { describe, expect, it } from 'vitest';
import { fmtClock, fmtNum } from './format';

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
