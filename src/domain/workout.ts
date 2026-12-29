/**
 * Estado do exercício atual no ecrã de treino (lógica pura, testada em workout.test.ts).
 * Separa "o que a prescrição pede" do "que a interface mostra", para não voltar a aparecer
 * uma linha de série por preencher depois de cumpridas as séries prescritas.
 */
export type SetKindUi = 'work' | 'warmup';

export interface ExerciseUiInput {
  /** Séries de trabalho já registadas neste exercício, nesta sessão. */
  workDone: number;
  /** Séries prescritas (já ajustadas ao deload). */
  target: number;
  /** Uma série está a ser editada. */
  editing: boolean;
  /** Modo do editor: série de trabalho ou aquecimento. */
  kind: SetKindUi;
  /** Há exercício seguinte na sessão. */
  hasNext: boolean;
}

export interface ExerciseUi {
  /** Prescrição cumprida. */
  done: boolean;
  /** Mostrar a linha "próxima série" na tabela (só enquanto faltam séries, ou para um aquecimento). */
  showNextRow: boolean;
  /** Ação principal da doca. */
  primary: 'guardar' | 'registar' | 'registar-aquecimento' | 'seguinte' | 'terminar';
  /** Botão secundário "Série extra" visível. */
  extra: boolean;
  /** Número da próxima série de trabalho (1-based). */
  nextNumber: number;
}

export function exerciseUi(i: ExerciseUiInput): ExerciseUi {
  const target = Math.max(1, Math.round(i.target));
  const done = i.workDone >= target;
  const nextNumber = i.workDone + 1;
  if (i.editing) return { done, showNextRow: false, primary: 'guardar', extra: false, nextNumber };
  if (i.kind === 'warmup') return { done, showNextRow: true, primary: 'registar-aquecimento', extra: false, nextNumber };
  if (done) return { done, showNextRow: false, primary: i.hasNext ? 'seguinte' : 'terminar', extra: true, nextNumber };
  return { done, showNextRow: true, primary: 'registar', extra: false, nextNumber };
}

/**
 * Interpreta um gesto de deslizar: só conta se for claramente horizontal (|dx| ≥ 2,5 × |dy|), com pelo menos
 * 70 px e em menos de 700 ms. Esquerda → exercício seguinte; direita → anterior.
 */
export function swipeDirection(dx: number, dy: number, ms: number): 'next' | 'prev' | null {
  if (ms > 700 || Math.abs(dx) < 70 || Math.abs(dx) < 2.5 * Math.abs(dy)) return null;
  return dx < 0 ? 'next' : 'prev';
}
