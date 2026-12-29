import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../db/seed';
import type { Equipment, Muscle } from '../db/types';
import { alternativesFor, chooseSplit, DEFAULT_ANSWERS, GENERATOR_IDS, generatePlan, type Answers, type Limitation } from './generator';

const lib = LIBRARY;
const byId = new Map(lib.map(e => [e.id, e]));
const gen = (p: Partial<Answers> = {}, seed = 0) => generatePlan({ ...DEFAULT_ANSWERS, ...p }, lib, seed);
const STRESSED: Record<Limitation, string[]> = {
  ombro: ['dips', 'press-militar', 'supino-barra'], lombar: ['peso-morto', 'remada-barra', 'agachamento', 'rdl'],
  joelho: ['agachamento', 'hack-squat', 'bulgaro', 'extensao-pernas'], cotovelo: ['skullcrusher', 'triceps-overhead'], punho: ['curl-barra', 'flexoes']
};

describe('gerador de planos', () => {
  it('só refere exercícios que existem na biblioteca', () => {
    for (const id of GENERATOR_IDS) expect(byId.has(id), id).toBe(true);
  });

  it('escolhe a divisão pelo número de dias', () => {
    expect(chooseSplit({ days: 3, split: 'auto' })).toBe('fullbody');
    expect(chooseSplit({ days: 4, split: 'auto' })).toBe('upperlower');
    expect(chooseSplit({ days: 6, split: 'auto' })).toBe('ppl');
    expect(chooseSplit({ days: 4, split: 'ppl' })).toBe('ppl');
  });

  const goals = ['hipertrofia', 'forca', 'manutencao'] as const;
  const splits = ['auto', 'fullbody', 'upperlower', 'ppl'] as const;
  for (const goal of goals) for (const split of splits) for (const days of [2, 3, 4, 5, 6]) {
    it(`plano válido: ${goal}, ${split}, ${days} dias`, () => {
      const p = gen({ goal, split, days });
      expect(p.days).toHaveLength(days);
      for (const d of p.days) {
        expect(d.slots.length, d.name).toBeGreaterThanOrEqual(4);
        expect(new Set(d.slots.map(s => s.exerciseId)).size, `${d.name} sem repetidos`).toBe(d.slots.length);
        for (const s of d.slots) {
          expect(byId.has(s.exerciseId)).toBe(true);
          expect(s.sets).toBeGreaterThanOrEqual(2);
          expect(s.sets).toBeLessThanOrEqual(5);
          expect(s.repMin).toBeLessThan(s.repMax);
          expect(s.rirTarget).toBeGreaterThanOrEqual(0);
          expect(s.restSec).toBeGreaterThanOrEqual(60);
        }
      }
    });
  }

  it('respeita o tempo por sessão', () => {
    for (const minutes of [45, 60, 75, 90]) for (const days of [2, 3, 4, 5, 6]) {
      const p = gen({ minutes, days });
      for (const d of p.days) expect(d.minutes, `${minutes} min, ${days} dias, ${d.name}`).toBeLessThanOrEqual(minutes + 1);
    }
  });

  it('mais tempo → mais volume', () => {
    const total = (m: number) => gen({ minutes: m }).days.reduce((t, d) => t + d.slots.reduce((u, s) => u + s.sets, 0), 0);
    expect(total(90)).toBeGreaterThan(total(45));
  });

  it('respeita o equipamento disponível', () => {
    const presets: Equipment[][] = [['Halteres', 'Peso corporal'], ['Barra', 'Halteres', 'Cabo', 'Peso corporal']];
    for (const equipment of presets) for (const days of [3, 4, 6]) {
      const p = gen({ equipment, days });
      for (const d of p.days) for (const s of d.slots) expect(equipment, s.exerciseId).toContain(byId.get(s.exerciseId)!.equipment);
    }
  });

  it('só halteres continua a dar um plano utilizável e avisa do que falta', () => {
    const p = gen({ equipment: ['Halteres'], days: 4 });
    for (const d of p.days) expect(d.slots.length).toBeGreaterThanOrEqual(4);
    expect(p.warnings.length).toBeGreaterThan(0);
  });

  it('exclui exercícios que carregam a zona com limitação', () => {
    for (const lim of Object.keys(STRESSED) as Limitation[]) {
      const p = gen({ limitations: [lim], days: 4 });
      const ids = p.days.flatMap(d => d.slots.map(s => s.exerciseId));
      for (const bad of STRESSED[lim]) expect(ids, `${lim}: ${bad}`).not.toContain(bad);
    }
  });

  it('prioridades recebem mais séries', () => {
    const vol = (p: ReturnType<typeof gen>, m: Muscle) => p.volume[m] ?? 0;
    expect(vol(gen({ priorities: ['Ombros'], minutes: 90 }), 'Ombros')).toBeGreaterThan(vol(gen({ minutes: 90 }), 'Ombros'));
    expect(vol(gen({ priorities: ['Glúteos'] }), 'Glúteos')).toBeGreaterThan(vol(gen(), 'Glúteos'));
  });

  it('cada grande grupo muscular é treinado ≥ 2×/semana com 4+ dias', () => {
    for (const days of [4, 5, 6]) {
      const p = gen({ days });
      const freq = new Map<Muscle, number>();
      for (const d of p.days) for (const m of new Set(d.slots.map(s => byId.get(s.exerciseId)!.muscle))) freq.set(m, (freq.get(m) ?? 0) + 1);
      for (const m of ['Peito', 'Costas', 'Quadríceps', 'Isquiotibiais'] as Muscle[]) expect(freq.get(m) ?? 0, `${days} dias: ${m}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('volume equilibrado: nenhum grande grupo fica esquecido e prioridade não canibaliza o resto', () => {
    const major: Muscle[] = ['Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Quadríceps', 'Isquiotibiais'];
    for (const days of [2, 3, 4, 5, 6]) for (const minutes of [45, 60, 75, 90]) {
      const p = gen({ days, minutes });
      for (const m of major) expect(p.volume[m] ?? 0, `${days}d ${minutes}min ${m}`).toBeGreaterThan(0);
    }
    for (const days of [4, 5, 6]) {
      const p = gen({ days, minutes: 60, priorities: ['Ombros'] });
      for (const m of ['Peito', 'Costas', 'Quadríceps'] as Muscle[]) expect(p.volume[m] ?? 0, `${days}d ${m}`).toBeGreaterThanOrEqual(8);
      expect(p.volume.Ombros ?? 0).toBeGreaterThanOrEqual(p.volume.Peito ?? 0);
    }
    const p = gen({ days: 4, minutes: 75 });
    for (const m of ['Peito', 'Costas', 'Quadríceps'] as Muscle[]) expect(p.volume[m] ?? 0, m).toBeGreaterThanOrEqual(10);
  });

  it('força usa reps baixas no primeiro composto do dia', () => {
    const p = gen({ goal: 'forca' });
    for (const d of p.days) expect(d.slots[0].repMax, d.name).toBeLessThanOrEqual(6);
  });

  it('número de exercícios por sessão acompanha o tempo', () => {
    const maxPerDay = (minutes: number) => Math.max(...gen({ minutes, days: 4 }).days.map(d => d.slots.length));
    expect(maxPerDay(45)).toBeLessThanOrEqual(5);
    expect(maxPerDay(60)).toBeLessThanOrEqual(6);
    expect(maxPerDay(90)).toBeGreaterThan(maxPerDay(45));
  });

  it('é determinístico e a semente dá variações', () => {
    expect(gen({}, 0)).toEqual(gen({}, 0));
    const ids = (s: number) => gen({}, s).days.flatMap(d => d.slots.map(x => x.exerciseId)).join();
    expect(ids(0)).not.toBe(ids(1));
  });

  it('ignora exercícios arquivados', () => {
    const archived = lib.map(e => e.id === 'supino-barra' ? { ...e, archived: 1 as const } : e);
    const p = generatePlan({ ...DEFAULT_ANSWERS }, archived, 0);
    expect(p.days.flatMap(d => d.slots.map(s => s.exerciseId))).not.toContain('supino-barra');
  });

  it('4 dias × 60 min (avançado): peito e costas ≥ 10 séries/semana, sem aviso de volume', () => {
    const p = gen({ days: 4, minutes: 60 });
    for (const m of ['Peito', 'Costas', 'Quadríceps', 'Isquiotibiais'] as Muscle[]) expect(p.volume[m] ?? 0, m).toBeGreaterThanOrEqual(10);
    expect(p.warnings.join()).not.toMatch(/Volume baixo/);
  });

  it('isolamentos com teto: ≤ 4 séries, ≤ 3 nos músculos pequenos sem prioridade', () => {
    const small: Muscle[] = ['Abdominais', 'Gémeos', 'Trapézio', 'Antebraço'];
    for (const days of [2, 3, 4, 5, 6]) for (const minutes of [45, 60, 75, 90]) {
      for (const d of gen({ days, minutes }).days) for (const s of d.slots) {
        const m = byId.get(s.exerciseId)!.muscle;
        if (s.repMin >= 10) expect(s.sets, `${days}d ${minutes}min ${s.exerciseId}`).toBeLessThanOrEqual(small.includes(m) ? 3 : 4);
      }
    }
  });

  it('deltoide lateral em pelo menos 2 dias com 4+ dias', () => {
    const lateral = new Set(['elevacoes-laterais-cabo', 'elevacoes-laterais', 'elevacoes-laterais-maquina', 'y-raise']);
    for (const days of [4, 5, 6]) {
      const n = gen({ days }).days.filter(d => d.slots.some(s => lateral.has(s.exerciseId))).length;
      expect(n, `${days} dias`).toBeGreaterThanOrEqual(2);
    }
  });

  it('avisa quando o volume fica abaixo do mínimo nos grandes grupos', () => {
    expect(gen({ days: 2, minutes: 45 }).warnings.join()).toMatch(/Volume baixo.*quadríceps/);
    expect(gen({ days: 2, minutes: 45, goal: 'manutencao' }).warnings.join()).not.toMatch(/Volume baixo.*peito/);
  });

  it('força: o primeiro composto é o levantamento com barra, salvo limitação', () => {
    const firsts = gen({ goal: 'forca' }).days.map(d => d.slots[0].exerciseId);
    expect(firsts).toEqual(expect.arrayContaining(['supino-barra', 'agachamento', 'peso-morto']));
    const safe = gen({ goal: 'forca', limitations: ['lombar'] }).days.map(d => d.slots[0].exerciseId);
    expect(safe).not.toContain('peso-morto');
    expect(safe).not.toContain('agachamento');
    // a semente não troca o levantamento principal
    expect(gen({ goal: 'forca' }, 1).days.map(d => d.slots[0].exerciseId)).toEqual(firsts);
  });

  it('alternativas para trocar: mesmo padrão, por ordem, sem o próprio', () => {
    const alt = alternativesFor('supino-barra');
    expect(alt[0]).toBe('supino-plano-halteres');
    expect(alt).not.toContain('supino-barra');
    for (const id of alt) expect(byId.has(id), id).toBe(true);
    expect(alternativesFor('nao-existe')).toEqual([]);
  });
});
