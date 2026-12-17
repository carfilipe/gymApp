import { describe, expect, it } from 'vitest';
import { parse } from './router';

describe('router', () => {
  it('rotas conhecidas', () => {
    expect(parse('#/plano')).toEqual({ name: 'plano' });
    expect(parse('#/gerador')).toEqual({ name: 'gerador' });
    expect(parse('#/treino/abc')).toEqual({ name: 'treino', id: 'abc' });
    expect(parse('#/historico')).toEqual({ name: 'historico' });
    expect(parse('#/historico/x1')).toEqual({ name: 'sessao', id: 'x1' });
    expect(parse('#/exercicios/supino-barra')).toEqual({ name: 'exercicio', id: 'supino-barra' });
    expect(parse('#/evolucao/a%20b')).toEqual({ name: 'evolucao', exerciseId: 'a b' });
  });
  it('desconhecidas e vazias vão para Hoje', () => {
    expect(parse('')).toEqual({ name: 'hoje' });
    expect(parse('#/xpto')).toEqual({ name: 'hoje' });
    expect(parse('#/treino')).toEqual({ name: 'hoje' });
  });
});
