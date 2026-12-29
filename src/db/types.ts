export type Id = string;

export type Muscle =
  | 'Peito' | 'Costas' | 'Ombros' | 'Bíceps' | 'Tríceps' | 'Antebraço'
  | 'Quadríceps' | 'Isquiotibiais' | 'Glúteos' | 'Gémeos' | 'Abdominais' | 'Trapézio' | 'Outro';

export const MUSCLES: Muscle[] = [
  'Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Antebraço',
  'Quadríceps', 'Isquiotibiais', 'Glúteos', 'Gémeos', 'Abdominais', 'Trapézio', 'Outro'
];

export type Equipment = 'Barra' | 'Halteres' | 'Máquina' | 'Cabo' | 'Peso corporal' | 'Smith' | 'Outro';
export const EQUIPMENT: Equipment[] = ['Barra', 'Halteres', 'Máquina', 'Cabo', 'Peso corporal', 'Smith', 'Outro'];

export interface Exercise {
  id: Id;
  name: string;
  muscle: Muscle;
  equipment: Equipment;
  /** Incremento de carga usado na progressão (kg). */
  increment: number;
  notes?: string;
  /** Músculos secundários (só para exercícios criados pelo utilizador; os da biblioteca vêm de exerciseInfo). */
  secondary?: Muscle[];
  /** Animação escolhida pelo utilizador (id de `MOTIONS`); sem valor usa a da biblioteca ou a genérica do músculo. */
  motion?: string;
  /** 1 = criado pelo utilizador. */
  custom?: 0 | 1;
  archived?: 0 | 1;
}

/** Foto ou vídeo do próprio utilizador a demonstrar a execução. */
export interface Media {
  id: Id;
  exerciseId: Id;
  blob: Blob;
  type: string;
  createdAt: number;
}

export interface Plan {
  id: Id;
  name: string;
  /** 1 = plano ativo (só um de cada vez). */
  active: 0 | 1;
  /** Duração do mesociclo em semanas (inclui deload). */
  weeks: number;
  startedAt: number;
}

export interface PlanDay {
  id: Id;
  planId: Id;
  order: number;
  name: string;
}

export interface PlanSlot {
  id: Id;
  dayId: Id;
  exerciseId: Id;
  order: number;
  sets: number;
  repMin: number;
  repMax: number;
  rirTarget: number;
  restSec: number;
  notes?: string;
}

export interface Session {
  id: Id;
  planDayId?: Id;
  name: string;
  startedAt: number;
  endedAt?: number;
  notes?: string;
  /** Ordem dos exercícios nesta sessão (permite trocar/adicionar sem mexer no plano). */
  exerciseOrder: Id[];
  /** 1 = feita numa semana de deload (fixado ao iniciar; não serve de base à progressão). Sem índice: não muda o esquema. */
  deload?: 0 | 1;
}

export type SetKind = 'work' | 'warmup';

export interface SetEntry {
  id: Id;
  sessionId: Id;
  exerciseId: Id;
  setIndex: number;
  kind: SetKind;
  kg: number;
  reps: number;
  rir: number | null;
  doneAt: number;
  /**
   * Peso corporal (kg) no momento da série, só em exercícios de peso corporal (v3). `kg` passa a ser o lastro;
   * a carga efetiva é kg + bodyKg × fração do exercício (domain/bodyweight.ts). Guardado na série para o
   * histórico não mudar quando o peso corporal muda.
   */
  bodyKg?: number;
}

/** Registo de peso corporal (v3). */
export interface BodyWeight {
  id: Id;
  /** Data do registo (ms). */
  date: number;
  kg: number;
}

export interface Backup {
  app: 'forja';
  schema: number;
  exportedAt: string;
  exercises: Exercise[];
  plans: Plan[];
  planDays: PlanDay[];
  planSlots: PlanSlot[];
  sessions: Session[];
  sets: SetEntry[];
  /** v3+. Backups antigos não têm (lidos como lista vazia). */
  bodyweights?: BodyWeight[];
}
