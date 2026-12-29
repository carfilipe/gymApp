import Dexie, { type Table } from 'dexie';
import type { Backup, BodyWeight, Exercise, Media, Plan, PlanDay, PlanSlot, Session, SetEntry } from './types';
import { saveSnapshot, snapshotDb, type SnapshotDB } from './snapshots';

/** Versão atual do esquema (= a última `this.version(N)` declarada abaixo). Vai nos backups. */
export const SCHEMA_VERSION = 3;
export const EXAMPLE_PLAN_NAME = 'PPL — exemplo (edita à vontade)';

export class ForjaDB extends Dexie {
  exercises!: Table<Exercise, string>;
  plans!: Table<Plan, string>;
  planDays!: Table<PlanDay, string>;
  planSlots!: Table<PlanSlot, string>;
  sessions!: Table<Session, string>;
  sets!: Table<SetEntry, string>;
  media!: Table<Media, string>;
  bodyweights!: Table<BodyWeight, string>;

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
    // v3: registos de peso corporal. As séries ganham `bodyKg` (opcional, sem índice): os dados existentes
    // não mudam — séries antigas de peso corporal continuam a valer só o lastro registado.
    this.version(3).stores({ bodyweights: 'id, date' }).upgrade(() => {});
  }
}

export const db = new ForjaDB();

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function exportBackup(d: ForjaDB = db): Promise<Backup> {
  const [exercises, plans, planDays, planSlots, sessions, sets, bodyweights] = await Promise.all([
    d.exercises.toArray(), d.plans.toArray(), d.planDays.toArray(),
    d.planSlots.toArray(), d.sessions.toArray(), d.sets.toArray(), d.bodyweights.toArray()
  ]);
  return { app: 'forja', schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(),
    exercises, plans, planDays, planSlots, sessions, sets, bodyweights };
}

/**
 * Leva um backup de um esquema antigo ao esquema atual, pelos mesmos passos que as migrações da BD
 * (um backup v1 importado tal como está saltava-as). Cada passo novo da BD → um passo aqui, com teste.
 */
export function migrateBackup(b: Backup): Backup {
  let out: Backup = { ...b };
  // v1 → v2: só acrescentou a tabela de fotos/vídeos, que não vai no backup; o plano de exemplo é removido
  // pela mesma regra da migração (se nunca foi usado).
  if (out.schema < 2) {
    const ex = out.plans.find(p => p.name === EXAMPLE_PLAN_NAME);
    if (ex) {
      const dayIds = new Set(out.planDays.filter(d => d.planId === ex.id).map(d => d.id));
      if (!out.sessions.some(s => s.planDayId && dayIds.has(s.planDayId))) {
        out = { ...out, plans: out.plans.filter(p => p.id !== ex.id), planDays: out.planDays.filter(d => !dayIds.has(d.id)),
          planSlots: out.planSlots.filter(sl => !dayIds.has(sl.dayId)) };
      }
    }
    out.schema = 2;
  }
  // v2 → v3: registos de peso corporal (vazios).
  if (out.schema < 3) out = { ...out, bodyweights: out.bodyweights ?? [], schema: 3 };
  return out;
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
  // Integridade referencial: um backup corrompido não pode deixar dados órfãos (séries sem treino, etc.).
  const uniq = <T extends { id: unknown }>(xs: T[], what: string) => {
    const seen = new Set<string>();
    for (const x of xs) {
      if (typeof x.id !== 'string' || !x.id) throw new Error(`Backup com ${what} inválidos.`);
      if (seen.has(x.id)) throw new Error(`Backup com ${what} duplicados.`);
      seen.add(x.id);
    }
    return seen;
  };
  const exIds = uniq(b.exercises!, 'exercícios');
  const planIds = uniq(b.plans!, 'planos');
  const dayIds = uniq(b.planDays!, 'dias de plano');
  uniq(b.planSlots!, 'exercícios de plano');
  const sessionIds = uniq(b.sessions!, 'treinos');
  for (const s of b.sessions!) {
    if (!Number.isFinite(s.startedAt) || !Array.isArray(s.exerciseOrder)) throw new Error('Backup com treinos inválidos.');
  }
  for (const d of b.planDays!) if (!planIds.has(d.planId)) throw new Error('Backup com dias de plano sem plano.');
  for (const sl of b.planSlots!) {
    if (!dayIds.has(sl.dayId) || !exIds.has(sl.exerciseId)) throw new Error('Backup com exercícios de plano sem dia ou exercício.');
    if (![sl.sets, sl.repMin, sl.repMax].every(Number.isFinite)) throw new Error('Backup com exercícios de plano inválidos.');
  }
  for (const s of b.sets!) {
    if (!sessionIds.has(s.sessionId)) throw new Error('Backup com séries sem treino.');
    if (!exIds.has(s.exerciseId)) throw new Error('Backup com séries de um exercício que não existe.');
    if (s.bodyKg != null && !(Number.isFinite(s.bodyKg) && s.bodyKg >= 0)) throw new Error('Backup com séries inválidas.');
  }
  if (b.bodyweights != null) {
    if (!Array.isArray(b.bodyweights)) throw new Error('Backup com pesos corporais inválidos.');
    uniq(b.bodyweights, 'pesos corporais');
    for (const w of b.bodyweights) if (!Number.isFinite(w.date) || !Number.isFinite(w.kg) || w.kg <= 0) throw new Error('Backup com pesos corporais inválidos.');
  }
}

/**
 * Substitui todos os dados numa única transação (tudo ou nada). Fotos/vídeos não fazem parte do backup e são mantidos.
 * Antes de apagar, guarda uma cópia automática do estado atual (se houver dados), para se poder repor.
 */
export async function importBackup(raw: unknown, d: ForjaDB = db, snaps: SnapshotDB = snapshotDb, reason = 'Antes de restaurar um backup'): Promise<void> {
  validateBackup(raw);
  const b = migrateBackup(raw);
  const current = await exportBackup(d);
  if (current.sessions.length || current.plans.length || current.sets.length) await saveSnapshot(current, reason, snaps);
  await d.transaction('rw', [d.exercises, d.plans, d.planDays, d.planSlots, d.sessions, d.sets, d.bodyweights], async () => {
    await Promise.all([d.exercises.clear(), d.plans.clear(), d.planDays.clear(),
      d.planSlots.clear(), d.sessions.clear(), d.sets.clear(), d.bodyweights.clear()]);
    await d.exercises.bulkAdd(b.exercises);
    await d.plans.bulkAdd(b.plans);
    await d.planDays.bulkAdd(b.planDays);
    await d.planSlots.bulkAdd(b.planSlots);
    await d.sessions.bulkAdd(b.sessions);
    await d.sets.bulkAdd(b.sets);
    await d.bodyweights.bulkAdd(b.bodyweights ?? []);
  });
}

export function setsToCsv(sets: SetEntry[], sessions: Session[], exercises: Exercise[]): string {
  const sName = new Map(sessions.map(s => [s.id, s.name]));
  const eName = new Map(exercises.map(e => [e.id, e.name]));
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = [...sets].sort((a, b) => a.doneAt - b.doneAt).map(s => [
    new Date(s.doneAt).toISOString(), sName.get(s.sessionId) ?? '', eName.get(s.exerciseId) ?? '',
    s.kind === 'warmup' ? 'aquecimento' : 'trabalho', String(s.setIndex + 1),
    String(s.kg).replace('.', ','), String(s.reps), s.rir == null ? '' : String(s.rir),
    s.bodyKg ? String(s.bodyKg).replace('.', ',') : ''
  ].map(esc).join(';'));
  // peso_corporal só nos exercícios de peso corporal (aí kg = lastro).
  return ['data;treino;exercicio;tipo;serie;kg;reps;rir;peso_corporal', ...rows].join('\n');
}
