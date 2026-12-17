import { db, type ForjaDB } from './db';
import type { Equipment, Exercise, Muscle } from './types';
import { EXTRA } from '../domain/libraryExtra';

type Row = [id: string, name: string, muscle: Muscle, equipment: Equipment, increment: number];

const BASE: Row[] = [
  ['supino-barra', 'Supino plano com barra', 'Peito', 'Barra', 2.5],
  ['supino-inclinado-halteres', 'Supino inclinado com halteres', 'Peito', 'Halteres', 2],
  ['supino-inclinado-barra', 'Supino inclinado com barra', 'Peito', 'Barra', 2.5],
  ['supino-maquina', 'Supino na máquina', 'Peito', 'Máquina', 2.5],
  ['peck-deck', 'Peck deck', 'Peito', 'Máquina', 2.5],
  ['cruzamento-cabos', 'Cruzamento de cabos', 'Peito', 'Cabo', 1.25],
  ['dips', 'Dips', 'Peito', 'Peso corporal', 2.5],
  ['press-militar', 'Press militar com barra', 'Ombros', 'Barra', 2.5],
  ['press-ombros-halteres', 'Press de ombros com halteres', 'Ombros', 'Halteres', 2],
  ['elevacoes-laterais', 'Elevações laterais com halteres', 'Ombros', 'Halteres', 1],
  ['elevacoes-laterais-cabo', 'Elevações laterais no cabo', 'Ombros', 'Cabo', 1.25],
  ['reverse-peck-deck', 'Reverse peck deck', 'Ombros', 'Máquina', 2.5],
  ['face-pull', 'Face pull', 'Ombros', 'Cabo', 2.5],
  ['triceps-corda', 'Extensão de tríceps com corda', 'Tríceps', 'Cabo', 2.5],
  ['triceps-overhead', 'Extensão de tríceps acima da cabeça', 'Tríceps', 'Cabo', 2.5],
  ['skullcrusher', 'Skull crusher', 'Tríceps', 'Barra', 2.5],
  ['elevacoes', 'Elevações (pull-ups)', 'Costas', 'Peso corporal', 2.5],
  ['puxada-frente', 'Puxada à frente', 'Costas', 'Cabo', 2.5],
  ['remada-barra', 'Remada com barra', 'Costas', 'Barra', 2.5],
  ['remada-halter', 'Remada unilateral com halter', 'Costas', 'Halteres', 2],
  ['remada-sentada', 'Remada sentada no cabo', 'Costas', 'Cabo', 2.5],
  ['remada-peito-apoiado', 'Remada com peito apoiado', 'Costas', 'Máquina', 2.5],
  ['pullover-cabo', 'Pullover no cabo', 'Costas', 'Cabo', 2.5],
  ['peso-morto', 'Peso morto', 'Costas', 'Barra', 5],
  ['encolhimentos', 'Encolhimentos', 'Trapézio', 'Halteres', 2],
  ['curl-barra', 'Curl com barra', 'Bíceps', 'Barra', 2.5],
  ['curl-inclinado', 'Curl inclinado com halteres', 'Bíceps', 'Halteres', 1],
  ['curl-martelo', 'Curl martelo', 'Bíceps', 'Halteres', 1],
  ['curl-cabo', 'Curl no cabo', 'Bíceps', 'Cabo', 2.5],
  ['agachamento', 'Agachamento com barra', 'Quadríceps', 'Barra', 2.5],
  ['hack-squat', 'Hack squat', 'Quadríceps', 'Máquina', 5],
  ['leg-press', 'Leg press', 'Quadríceps', 'Máquina', 5],
  ['extensao-pernas', 'Extensão de pernas', 'Quadríceps', 'Máquina', 2.5],
  ['bulgaro', 'Agachamento búlgaro', 'Quadríceps', 'Halteres', 2],
  ['rdl', 'Peso morto romeno', 'Isquiotibiais', 'Barra', 2.5],
  ['curl-femoral-sentado', 'Curl femoral sentado', 'Isquiotibiais', 'Máquina', 2.5],
  ['curl-femoral-deitado', 'Curl femoral deitado', 'Isquiotibiais', 'Máquina', 2.5],
  ['hip-thrust', 'Hip thrust', 'Glúteos', 'Barra', 5],
  ['abducao', 'Abdução de anca', 'Glúteos', 'Máquina', 2.5],
  ['gemeos-pe', 'Gémeos em pé', 'Gémeos', 'Máquina', 5],
  ['gemeos-sentado', 'Gémeos sentado', 'Gémeos', 'Máquina', 2.5],
  ['crunch-cabo', 'Crunch no cabo', 'Abdominais', 'Cabo', 2.5],
  ['elevacao-pernas', 'Elevação de pernas suspenso', 'Abdominais', 'Peso corporal', 0],
  ['curl-pulso', 'Curl de pulso', 'Antebraço', 'Halteres', 1]
];

const EXERCISES: Row[] = [...BASE, ...EXTRA.map(([id, name, muscle, equipment, increment]) => [id, name, muscle, equipment, increment] as Row)];

/** Acrescenta à biblioteca os exercícios base que faltem (não toca em planos nem em exercícios editados). */
export async function seedLibrary(d: ForjaDB = db): Promise<void> {
  await d.transaction('rw', d.exercises, async () => {
    const have = new Set(await d.exercises.toCollection().primaryKeys());
    const missing: Exercise[] = EXERCISES.filter(([id]) => !have.has(id))
      .map(([id, name, muscle, equipment, increment]) => ({ id, name, muscle, equipment, increment, archived: 0, custom: 0 }));
    if (missing.length) await d.exercises.bulkAdd(missing);
  });
}

export const LIBRARY_IDS = EXERCISES.map(([id]) => id);

/** Biblioteca base (id, nome, músculo, equipamento), para o gerador de planos e testes. */
export const LIBRARY: Pick<Exercise, 'id' | 'name' | 'muscle' | 'equipment'>[] =
  EXERCISES.map(([id, name, muscle, equipment]) => ({ id, name, muscle, equipment }));
