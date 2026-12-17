import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../db/seed';
import { MUSCLES } from '../db/types';
import { bounds, cycle, dist, draw, frameAt, highlightParts, ik, LIBRARY_MOTIONS, MOTIONS, motionIdFor, SEG, toolFor } from './motion';

const finite = (p: [number, number]) => Number.isFinite(p[0]) && Number.isFinite(p[1]);

describe('animações', () => {
  it('todos os exercícios da biblioteca têm animação específica', () => {
    for (const e of LIBRARY) {
      const m = motionIdFor(e);
      expect(m, e.id).not.toBeNull();
      expect(m!.generic, e.id).toBe(false);
      expect(MOTIONS[m!.id], e.id).toBeDefined();
    }
  });
  it('o mapeamento não refere exercícios nem padrões inexistentes', () => {
    const ids = new Set(LIBRARY.map(e => e.id));
    for (const [ex, mo] of Object.entries(LIBRARY_MOTIONS)) {
      expect(ids.has(ex), ex).toBe(true);
      expect(MOTIONS[mo], mo).toBeDefined();
    }
  });
  it('exercícios próprios usam a animação escolhida ou a genérica do músculo', () => {
    expect(motionIdFor({ id: 'x', muscle: 'Peito', motion: 'fly' })).toEqual({ id: 'fly', generic: false });
    expect(motionIdFor({ id: 'x', muscle: 'Peito' })).toEqual({ id: 'press-flat', generic: true });
    expect(motionIdFor({ id: 'x', muscle: 'Peito', motion: 'nao-existe' })?.id).toBe('press-flat');
    expect(motionIdFor({ id: 'x', muscle: 'Outro' })).toBeNull();
    for (const m of MUSCLES.filter(m => m !== 'Outro')) expect(motionIdFor({ id: 'x', muscle: m }), m).not.toBeNull();
  });
  it('todas as posturas dão coordenadas finitas e segmentos com o comprimento certo', () => {
    for (const [id, m] of Object.entries(MOTIONS)) {
      for (const k of [0, 0.3, 0.5, 0.8, 1]) {
        const f = frameAt(m, k);
        if (f.view === 'side') {
          for (const p of [f.hip, f.knee, f.ankle, f.shoulder, f.elbow, f.wrist, f.head, f.toe]) expect(finite(p), id).toBe(true);
          expect(dist(f.hip, f.knee), `${id} coxa`).toBeCloseTo(SEG.th, 1);
          expect(dist(f.knee, f.ankle), `${id} perna`).toBeCloseTo(SEG.sh, 1);
          expect(dist(f.hip, f.shoulder), `${id} tronco`).toBeCloseTo(SEG.torso, 1);
          expect(dist(f.shoulder, f.elbow), `${id} braço`).toBeCloseTo(SEG.ua, 1);
          expect(dist(f.elbow, f.wrist), `${id} antebraço`).toBeCloseTo(SEG.fa, 1);
        } else {
          for (const p of [...f.sh, ...f.el, ...f.wr, ...f.kn, ...f.an]) expect(finite(p), id).toBe(true);
        }
      }
      const [x0, y0, x1, y1] = bounds(m, { tool: toolFor(m, 'Barra'), cable: false, hi: new Map() });
      expect(x1 - x0, id).toBeGreaterThan(20);
      expect(y1 - y0, id).toBeGreaterThan(20);
    }
  });
  it('o movimento muda de facto entre início e viragem', () => {
    for (const [id, m] of Object.entries(MOTIONS)) {
      if (id === 'plank') continue; // isométrico
      const a = JSON.stringify(frameAt(m, 0)), b = JSON.stringify(frameAt(m, 1));
      expect(a === b, id).toBe(false);
    }
  });
  it('cinemática inversa chega ao alvo quando é alcançável e mantém os comprimentos', () => {
    const [j, end] = ik([0, 0], [30, 40], 40, 38, 1);
    expect(dist(end, [30, 40])).toBeLessThan(0.01);
    expect(dist([0, 0], j)).toBeCloseTo(40, 5);
    expect(dist(j, end)).toBeCloseTo(38, 5);
    const [j2] = ik([0, 0], [30, 40], 40, 38, -1);
    expect(dist(j, j2)).toBeGreaterThan(1); // dobra para o outro lado
    const [, far] = ik([0, 0], [500, 0], 40, 38, 1); // fora de alcance: estica ao máximo
    expect(dist([0, 0], far)).toBeCloseTo(78, 1);
  });
  it('ciclo começa e termina no início, com pausa na viragem', () => {
    expect(cycle(0)).toBe(0);
    expect(cycle(0.53)).toBe(1);
    expect(cycle(0.999)).toBeLessThan(0.01);
    expect(cycle(1.25)).toBeCloseTo(cycle(0.25));
  });
  it('destaca o músculo principal e os secundários', () => {
    const h = highlightParts('Peito', ['Tríceps', 'Ombros']);
    expect(h.get('torso')).toBe('hi');
    expect(h.get('ua')).toBe('hi2');
    expect(h.get('delt')).toBe('hi2');
    const shapes = draw(MOTIONS['press-flat'], frameAt(MOTIONS['press-flat'], 0.5), { tool: 'bar', cable: false, hi: h });
    expect(shapes.some(s => s.k === 'line' && s.c === 'hi')).toBe(true);
  });
  it('a ferramenta segue o equipamento', () => {
    expect(toolFor(MOTIONS.curl, 'Halteres')).toBe('db');
    expect(toolFor(MOTIONS.curl, 'Barra')).toBe('bar');
    expect(toolFor(MOTIONS.curl, 'Cabo')).toBe('handle');
    expect(toolFor(MOTIONS.pullup, 'Barra')).toBe('none');
  });
});
