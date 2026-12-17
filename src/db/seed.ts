import { db, uid, type ForjaDB } from './db';
import type { Equipment, Exercise, Muscle, PlanSlot } from './types';

type Row = [id: string, name: string, muscle: Muscle, equipment: Equipment, increment: number];

const EXERCISES: Row[] = [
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

type SlotSeed = [exerciseId: string, sets: number, repMin: number, repMax: number, rir: number, rest: number];

const PLAN: { name: string; slots: SlotSeed[] }[] = [
  { name: 'Push A', slots: [
    ['supino-barra', 3, 5, 8, 2, 180],
    ['supino-inclinado-halteres', 3, 8, 10, 1, 150],
    ['press-ombros-halteres', 2, 8, 12, 1, 120],
    ['peck-deck', 3, 12, 15, 1, 90],
    ['elevacoes-laterais', 4, 12, 20, 0, 60],
    ['triceps-corda', 3, 10, 15, 1, 75],
    ['triceps-overhead', 2, 10, 15, 1, 75]
  ] },
  { name: 'Pull A', slots: [
    ['elevacoes', 3, 6, 10, 2, 150],
    ['remada-barra', 3, 6, 10, 2, 150],
    ['remada-sentada', 3, 10, 12, 1, 120],
    ['pullover-cabo', 2, 12, 15, 1, 90],
    ['reverse-peck-deck', 3, 12, 20, 0, 60],
    ['curl-inclinado', 3, 8, 12, 1, 75],
    ['curl-martelo', 2, 10, 15, 1, 60]
  ] },
  { name: 'Legs A', slots: [
    ['agachamento', 3, 5, 8, 2, 180],
    ['rdl', 3, 6, 10, 2, 150],
    ['leg-press', 3, 10, 15, 1, 120],
    ['curl-femoral-sentado', 3, 10, 15, 1, 90],
    ['extensao-pernas', 2, 12, 15, 0, 75],
    ['gemeos-pe', 4, 8, 15, 1, 60],
    ['crunch-cabo', 3, 10, 15, 1, 60]
  ] }
];

export async function seedIfEmpty(d: ForjaDB = db): Promise<void> {
  await d.transaction('rw', [d.exercises, d.plans, d.planDays, d.planSlots], async () => {
    if ((await d.exercises.count()) > 0) return;
    const ex: Exercise[] = EXERCISES.map(([id, name, muscle, equipment, increment]) =>
      ({ id, name, muscle, equipment, increment, archived: 0 }));
    await d.exercises.bulkAdd(ex);

    const planId = uid();
    await d.plans.add({ id: planId, name: 'PPL — exemplo (edita à vontade)', active: 1, weeks: 5, startedAt: Date.now() });
    const slots: PlanSlot[] = [];
    for (const [order, day] of PLAN.entries()) {
      const dayId = uid();
      await d.planDays.add({ id: dayId, planId, order, name: day.name });
      day.slots.forEach(([exerciseId, sets, repMin, repMax, rirTarget, restSec], i) =>
        slots.push({ id: uid(), dayId, exerciseId, order: i, sets, repMin, repMax, rirTarget, restSec }));
    }
    await d.planSlots.bulkAdd(slots);
  });
}
