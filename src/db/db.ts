import Dexie, { type Table } from 'dexie';
import type { Backup, Exercise, Plan, PlanDay, PlanSlot, Session, SetEntry } from './types';

export const SCHEMA_VERSION = 1;

export class ForjaDB extends Dexie {
  exercises!: Table<Exercise, string>;
  plans!: Table<Plan, string>;
  planDays!: Table<PlanDay, string>;
  planSlots!: Table<PlanSlot, string>;
  sessions!: Table<Session, string>;
  sets!: Table<SetEntry, string>;

  constructor(name = 'forja') {
    super(name);
    this.version(SCHEMA_VERSION).stores({
      exercises: 'id, name, muscle, archived',
      plans: 'id, active',
      planDays: 'id, planId, [planId+order]',
      planSlots: 'id, dayId, exerciseId, [dayId+order]',
      sessions: 'id, startedAt, endedAt, planDayId',
      sets: 'id, sessionId, exerciseId, doneAt, [exerciseId+doneAt], [sessionId+exerciseId]'
    });
  }
}

export const db = new ForjaDB();

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function exportBackup(d: ForjaDB = db): Promise<Backup> {
  const [exercises, plans, planDays, planSlots, sessions, sets] = await Promise.all([
    d.exercises.toArray(), d.plans.toArray(), d.planDays.toArray(),
    d.planSlots.toArray(), d.sessions.toArray(), d.sets.toArray()
  ]);
  return { app: 'forja', schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(),
    exercises, plans, planDays, planSlots, sessions, sets };
}

/** Valida a estrutura mínima de um backup antes de tocar na base de dados. */
export function validateBackup(x: unknown): asserts x is Backup {
  const b = x as Partial<Backup> | null;
  if (!b || b.app !== 'forja') throw new Error('Ficheiro não é um backup da Forja.');
  if (typeof b.schema !== 'number' || b.schema > SCHEMA_VERSION)
    throw new Error('Backup de uma versão mais recente da app.');
  for (const k of ['exercises', 'plans', 'planDays', 'planSlots', 'sessions', 'sets'] as const) {
    if (!Array.isArray(b[k])) throw new Error(`Backup incompleto: falta "${k}".`);
  }
  for (const s of b.sets!) {
    if (typeof s.id !== 'string' || typeof s.kg !== 'number' || typeof s.reps !== 'number')
      throw new Error('Backup com séries inválidas.');
  }
}

/** Substitui todos os dados numa única transação (tudo ou nada). */
export async function importBackup(raw: unknown, d: ForjaDB = db): Promise<void> {
  validateBackup(raw);
  const b = raw;
  await d.transaction('rw', [d.exercises, d.plans, d.planDays, d.planSlots, d.sessions, d.sets], async () => {
    await Promise.all([d.exercises.clear(), d.plans.clear(), d.planDays.clear(),
      d.planSlots.clear(), d.sessions.clear(), d.sets.clear()]);
    await d.exercises.bulkAdd(b.exercises);
    await d.plans.bulkAdd(b.plans);
    await d.planDays.bulkAdd(b.planDays);
    await d.planSlots.bulkAdd(b.planSlots);
    await d.sessions.bulkAdd(b.sessions);
    await d.sets.bulkAdd(b.sets);
  });
}

export function setsToCsv(sets: SetEntry[], sessions: Session[], exercises: Exercise[]): string {
  const sName = new Map(sessions.map(s => [s.id, s.name]));
  const eName = new Map(exercises.map(e => [e.id, e.name]));
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = [...sets].sort((a, b) => a.doneAt - b.doneAt).map(s => [
    new Date(s.doneAt).toISOString(), sName.get(s.sessionId) ?? '', eName.get(s.exerciseId) ?? '',
    s.kind === 'warmup' ? 'aquecimento' : 'trabalho', String(s.setIndex + 1),
    String(s.kg).replace('.', ','), String(s.reps), s.rir == null ? '' : String(s.rir)
  ].map(esc).join(';'));
  return ['data;treino;exercicio;tipo;serie;kg;reps;rir', ...rows].join('\n');
}
