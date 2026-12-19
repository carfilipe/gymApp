import Dexie, { type Table } from 'dexie';
import type { Backup, Exercise, Media, Plan, PlanDay, PlanSlot, Session, SetEntry } from './types';
import { saveSnapshot, snapshotDb, type SnapshotDB } from './snapshots';

/** Versão atual do esquema (= a última `this.version(N)` declarada abaixo). Vai nos backups. */
export const SCHEMA_VERSION = 2;
export const EXAMPLE_PLAN_NAME = 'PPL — exemplo (edita à vontade)';

export class ForjaDB extends Dexie {
  exercises!: Table<Exercise, string>;
  plans!: Table<Plan, string>;
  planDays!: Table<PlanDay, string>;
  planSlots!: Table<PlanSlot, string>;
  sessions!: Table<Session, string>;
  sets!: Table<SetEntry, string>;
  media!: Table<Media, string>;

  constructor(name = 'forja') {
    super(name);
    // Cada versão é declarada com o seu número fixo. Nunca editar uma versão existente:
    // para mudar o esquema, acrescentar this.version(N+1) com upgrade() e atualizar SCHEMA_VERSION.
    this.version(1).stores({
      exercises: 'id, name, muscle, archived',
      plans: 'id, active',
      planDays: 'id, planId, [planId+order]',
      planSlots: 'id, dayId, exerciseId, [dayId+order]',
      sessions: 'id, startedAt, endedAt, planDayId',
      sets: 'id, sessionId, exerciseId, doneAt, [exerciseId+doneAt], [sessionId+exerciseId]'
    });
    // v2: fotos/vídeos por exercício; remove o plano de exemplo da v0.1 se nunca foi usado.
    this.version(2).stores({ media: 'id, exerciseId' }).upgrade(async tx => {
      const plans = tx.table<Plan, string>('plans');
      const ex = await plans.filter(p => p.name === EXAMPLE_PLAN_NAME).first();
      if (!ex) return;
      const days = await tx.table<PlanDay, string>('planDays').where('planId').equals(ex.id).toArray();
      const dayIds = days.map(d => d.id);
      const used = dayIds.length ? await tx.table<Session, string>('sessions').where('planDayId').anyOf(dayIds).count() : 0;
      if (used > 0) return;
      await tx.table('planSlots').where('dayId').anyOf(dayIds).delete();
      await tx.table('planDays').where('planId').equals(ex.id).delete();
      await plans.delete(ex.id);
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
  const ids = new Set<string>();
  for (const s of b.sets!) {
    if (ids.has(s.id)) throw new Error('Backup com séries duplicadas.');
    ids.add(s.id);
    if (typeof s.id !== 'string' || typeof s.sessionId !== 'string' || typeof s.exerciseId !== 'string'
      || !Number.isFinite(s.kg) || !Number.isFinite(s.reps) || s.kg < 0 || s.reps < 0)
      throw new Error('Backup com séries inválidas.');
  }
  for (const e of b.exercises!) {
    if (typeof e.id !== 'string' || typeof e.name !== 'string') throw new Error('Backup com exercícios inválidos.');
  }
}

/**
 * Substitui todos os dados numa única transação (tudo ou nada). Fotos/vídeos não fazem parte do backup e são mantidos.
 * Antes de apagar, guarda uma cópia automática do estado atual (se houver dados), para se poder repor.
 */
export async function importBackup(raw: unknown, d: ForjaDB = db, snaps: SnapshotDB = snapshotDb, reason = 'Antes de restaurar um backup'): Promise<void> {
  validateBackup(raw);
  const b = raw;
  const current = await exportBackup(d);
  if (current.sessions.length || current.plans.length || current.sets.length) await saveSnapshot(current, reason, snaps);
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
