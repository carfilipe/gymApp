import { describe, expect, it } from 'vitest';
import { exerciseUi, swipeDirection } from './workout';

const base = { workDone: 0, target: 3, editing: false, kind: 'work' as const, hasNext: true };

describe('ecrã de treino: estado do exercício', () => {
  it('enquanto faltam séries mostra a linha da próxima e "Registar série N"', () => {
    for (const workDone of [0, 1, 2]) {
      const u = exerciseUi({ ...base, workDone });
      expect(u).toMatchObject({ done: false, showNextRow: true, primary: 'registar', nextNumber: workDone + 1 });
    }
  });
  it('regressão: 3×10–15 com 3 séries feitas não mostra uma 4.ª linha por preencher', () => {
    const u = exerciseUi({ ...base, workDone: 3 });
    expect(u.showNextRow).toBe(false);
    expect(u).toMatchObject({ done: true, primary: 'seguinte', extra: true });
  });
  it('último exercício cumprido → terminar treino', () => {
    expect(exerciseUi({ ...base, workDone: 3, hasNext: false }).primary).toBe('terminar');
  });
  it('séries extra continuam sem linha fantasma', () => {
    expect(exerciseUi({ ...base, workDone: 5 }).showNextRow).toBe(false);
  });
  it('aquecimento mostra sempre a linha, mesmo com a prescrição cumprida', () => {
    expect(exerciseUi({ ...base, workDone: 3, kind: 'warmup' })).toMatchObject({ showNextRow: true, primary: 'registar-aquecimento' });
  });
  it('a editar: sem linha da próxima, ação guardar', () => {
    expect(exerciseUi({ ...base, editing: true })).toMatchObject({ showNextRow: false, primary: 'guardar' });
  });
  it('alvo inválido (0 ou decimal) conta como pelo menos 1 série', () => {
    expect(exerciseUi({ ...base, target: 0, workDone: 1 }).done).toBe(true);
    expect(exerciseUi({ ...base, target: 2.6, workDone: 2 }).done).toBe(false);
  });
});

describe('deslizar entre exercícios', () => {
  it('esquerda = seguinte, direita = anterior', () => {
    expect(swipeDirection(-120, 10, 300)).toBe('next');
    expect(swipeDirection(120, -10, 300)).toBe('prev');
  });
  it('ignora gestos curtos, lentos ou diagonais (scroll)', () => {
    expect(swipeDirection(-40, 0, 200)).toBeNull();
    expect(swipeDirection(-120, 0, 1200)).toBeNull();
    expect(swipeDirection(-120, 80, 300)).toBeNull();
  });
});
