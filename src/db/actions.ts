import { db, uid } from './db';
import type { Plan, PlanDay, PlanSlot, Session, SetEntry, SetKind } from './types';
import { isDeloadWeek } from '../domain/progression';
import { trainedMesoWeek } from '../domain/stats';
import { usesBodyweight, validBodyweight } from '../domain/bodyweight';

export async function activePlan() {
  return db.plans.where('active').equals(1).first();
}

export async function planDays(planId: string): Promise<PlanDay[]> {
  return db.planDays.where('planId').equals(planId).sortBy('order');
}

export async function daySlots(dayId: string): Promise<PlanSlot[]> {
  return db.planSlots.where('dayId').equals(dayId).sortBy('order');
}

/** Semana atual do mesociclo do plano, contada pelas semanas em que houve treino deste plano. */
export async function planWeek(plan: Plan, now = Date.now()): Promise<number> {
  const dayIds = new Set((await planDays(plan.id)).map(d => d.id));
  const starts = (await db.sessions.where('startedAt').aboveOrEqual(plan.startedAt - 7 * 86_400_000).toArray())
    .filter(s => !!s.endedAt && !!s.planDayId && dayIds.has(s.planDayId)).map(s => s.startedAt);
  return trainedMesoWeek(plan.startedAt, plan.weeks, starts, now);
}

export async function openSession(): Promise<Session | undefined> {
  const all = await db.sessions.orderBy('startedAt').reverse().limit(5).toArray();
  return all.find(s => !s.endedAt);
}

/** Próximo dia do plano: o seguinte ao último dia concluído (rotação). */
export async function nextDay(): Promise<PlanDay | undefined> {
  const plan = await activePlan();
  if (!plan) return undefined;
  const days = await planDays(plan.id);
  if (days.length === 0) return undefined;
  const dayIds = new Set(days.map(d => d.id));
  const done = await db.sessions.orderBy('startedAt').reverse().filter(s => !!s.endedAt && !!s.planDayId && dayIds.has(s.planDayId)).first();
  if (!done) return days[0];
  const i = days.findIndex(d => d.id === done.planDayId);
  return days[(i + 1) % days.length];
}

export async function startSession(day?: PlanDay): Promise<string> {
  const existing = await openSession();
  if (existing) return existing.id;
  const slots = day ? await daySlots(day.id) : [];
  const plan = day ? await db.plans.get(day.planId) : undefined;
  const now = Date.now();
  const deload = plan && isDeloadWeek(await planWeek(plan, now), plan.weeks) ? 1 : 0;
  const id = uid();
  await db.sessions.add({ id, planDayId: day?.id, name: day?.name ?? 'Treino livre', startedAt: now, exerciseOrder: slots.map(s => s.exerciseId), deload });
  return id;
}

export async function logSet(p: { sessionId: string; exerciseId: string; kind: SetKind; kg: number; reps: number; rir: number | null }): Promise<SetEntry> {
  return db.transaction('rw', db.sets, db.bodyweights, async () => {
    const n = await db.sets.where('[sessionId+exerciseId]').equals([p.sessionId, p.exerciseId]).count();
    const doneAt = Date.now();
    // Exercícios de peso corporal: guarda o peso corporal em vigor (kg passa a ser o lastro).
    const bw = usesBodyweight(p.exerciseId) ? (await db.bodyweights.where('date').belowOrEqual(doneAt).last())?.kg : undefined;
    const entry: SetEntry = { id: uid(), setIndex: n, doneAt, ...p, ...(bw ? { bodyKg: bw } : {}) };
    await db.sets.add(entry);
    return entry;
  });
}

export async function updateSet(id: string, patch: Partial<Pick<SetEntry, 'kg' | 'reps' | 'rir' | 'kind'>>) {
  await db.sets.update(id, patch);
}

export async function deleteSet(id: string) {
  await db.transaction('rw', db.sets, async () => {
    const s = await db.sets.get(id);
    if (!s) return;
    await db.sets.delete(id);
    const rest = await db.sets.where('[sessionId+exerciseId]').equals([s.sessionId, s.exerciseId]).sortBy('doneAt');
    await Promise.all(rest.map((x, i) => (x.setIndex !== i ? db.sets.update(x.id, { setIndex: i }) : null)));
  });
}

/** Repõe uma série apagada (desfazer), com o mesmo id e na mesma posição, e renumera as do exercício. */
export async function restoreSet(entry: SetEntry) {
  await db.transaction('rw', db.sessions, db.sets, async () => {
    if (!(await db.sessions.get(entry.sessionId))) return;
    const others = (await db.sets.where('[sessionId+exerciseId]').equals([entry.sessionId, entry.exerciseId]).toArray())
      .filter(x => x.id !== entry.id).sort((a, b) => a.setIndex - b.setIndex);
    // Volta ao lugar onde estava (desfazer), mesmo que outras séries tenham sido registadas depois.
    others.splice(Math.min(entry.setIndex, others.length), 0, entry);
    await db.sets.put({ ...entry, setIndex: others.indexOf(entry) });
    await Promise.all(others.map((x, i) => (x !== entry && x.setIndex !== i ? db.sets.update(x.id, { setIndex: i }) : null)));
  });
}

export async function finishSession(id: string, notes?: string) {
  const count = await db.sets.where('sessionId').equals(id).count();
  if (count === 0) { await db.sessions.delete(id); return false; }
  await db.sessions.update(id, { endedAt: Date.now(), notes });
  return true;
}

export async function deleteSession(id: string) {
  await db.transaction('rw', db.sessions, db.sets, async () => {
    await db.sets.where('sessionId').equals(id).delete();
    await db.sessions.delete(id);
  });
}

/** Séries da sessão anterior mais recente (concluída) em que o exercício foi feito. */
export async function lastSetsFor(exerciseId: string, beforeSessionId?: string): Promise<SetEntry[]> {
  const recent = await db.sets.where('[exerciseId+doneAt]').between([exerciseId, 0], [exerciseId, Infinity]).reverse().limit(60).toArray();
  const sid = recent.find(s => s.sessionId !== beforeSessionId)?.sessionId;
  if (!sid) return [];
  return recent.filter(s => s.sessionId === sid).sort((a, b) => a.setIndex - b.setIndex);
}

/**
 * Séries das últimas `n` sessões em que o exercício foi feito (mais recente primeiro), excluindo a sessão
 * atual, sessões de deload e sessões apagadas. Base da sugestão de carga e da coluna "anterior".
 */
export async function recentSessionSets(exerciseId: string, beforeSessionId?: string, n = 2): Promise<SetEntry[][]> {
  const recent = await db.sets.where('[exerciseId+doneAt]').between([exerciseId, 0], [exerciseId, Infinity]).reverse().limit(300).toArray();
  const ids = [...new Set(recent.map(s => s.sessionId))].filter(id => id !== beforeSessionId);
  const sessions = await db.sessions.bulkGet(ids);
  const out: SetEntry[][] = [];
  for (const [i, id] of ids.entries()) {
    const se = sessions[i];
    if (!se || se.deload === 1) continue;
    out.push(recent.filter(s => s.sessionId === id).sort((a, b) => a.setIndex - b.setIndex));
    if (out.length >= n) break;
  }
  return out;
}

/** Último peso corporal registado. */
export async function currentBodyweight(): Promise<number | undefined> {
  return (await db.bodyweights.orderBy('date').last())?.kg;
}

/**
 * Regista o peso corporal (um registo por dia: o do mesmo dia é substituído). Não altera séries passadas:
 * cada série guarda o peso em vigor quando foi feita.
 */
export async function setBodyweight(kg: number, at = Date.now()): Promise<void> {
  if (!validBodyweight(kg)) throw new Error('Peso corporal fora do intervalo (30–250 kg).');
  const d = new Date(at); d.setHours(0, 0, 0, 0);
  const from = d.getTime(), to = from + 86_400_000;
  await db.transaction('rw', db.bodyweights, async () => {
    await db.bodyweights.where('date').between(from, to, true, false).delete();
    await db.bodyweights.add({ id: uid(), date: at, kg: Math.round(kg * 10) / 10 });
  });
}
