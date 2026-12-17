import { db, uid } from './db';
import type { Plan, PlanDay, PlanSlot } from './types';

const nextOrder = (xs: { order: number }[]) => (xs.length ? Math.max(...xs.map(x => x.order)) + 1 : 0);

export async function createPlan(p: { name: string; weeks: number; days: string[] }): Promise<string> {
  const name = p.name.trim();
  if (!name) throw new Error('Dá um nome ao plano.');
  if (!Number.isInteger(p.weeks) || p.weeks < 1 || p.weeks > 16) throw new Error('Semanas entre 1 e 16.');
  const days = p.days.map(d => d.trim()).filter(Boolean);
  if (days.length < 1 || days.length > 7) throw new Error('Entre 1 e 7 dias.');
  const id = uid();
  await db.transaction('rw', db.plans, db.planDays, async () => {
    await db.plans.toCollection().modify({ active: 0 });
    await db.plans.add({ id, name, active: 1, weeks: p.weeks, startedAt: Date.now() });
    await db.planDays.bulkAdd(days.map((n, order) => ({ id: uid(), planId: id, order, name: n })));
  });
  return id;
}

export async function activatePlan(id: string) {
  await db.transaction('rw', db.plans, async () => {
    await db.plans.toCollection().modify({ active: 0 });
    await db.plans.update(id, { active: 1 });
  });
}

/** Apaga o plano, dias e exercícios do plano. O histórico de treinos mantém-se. */
export async function deletePlan(id: string) {
  await db.transaction('rw', db.plans, db.planDays, db.planSlots, async () => {
    const days = await db.planDays.where('planId').equals(id).primaryKeys();
    if (days.length) await db.planSlots.where('dayId').anyOf(days).delete();
    await db.planDays.where('planId').equals(id).delete();
    const wasActive = (await db.plans.get(id))?.active === 1;
    await db.plans.delete(id);
    if (wasActive) {
      const other = await db.plans.toCollection().first();
      if (other) await db.plans.update(other.id, { active: 1 });
    }
  });
}

export async function duplicatePlan(src: Plan): Promise<string> {
  const id = uid();
  await db.transaction('rw', db.plans, db.planDays, db.planSlots, async () => {
    await db.plans.toCollection().modify({ active: 0 });
    await db.plans.add({ ...src, id, name: `${src.name} (cópia)`, active: 1, startedAt: Date.now() });
    const days = await db.planDays.where('planId').equals(src.id).toArray();
    for (const d of days) {
      const nd = uid();
      await db.planDays.add({ ...d, id: nd, planId: id });
      const ss = await db.planSlots.where('dayId').equals(d.id).toArray();
      await db.planSlots.bulkAdd(ss.map(s => ({ ...s, id: uid(), dayId: nd })));
    }
  });
  return id;
}

export async function addDay(planId: string, name?: string): Promise<string> {
  return db.transaction('rw', db.planDays, async () => {
    const days = await db.planDays.where('planId').equals(planId).toArray();
    const id = uid();
    await db.planDays.add({ id, planId, order: nextOrder(days), name: name?.trim() || `Dia ${days.length + 1}` });
    return id;
  });
}

export async function duplicateDay(d: PlanDay): Promise<string> {
  return db.transaction('rw', db.planDays, db.planSlots, async () => {
    const days = await db.planDays.where('planId').equals(d.planId).toArray();
    const id = uid();
    await db.planDays.add({ id, planId: d.planId, order: nextOrder(days), name: `${d.name} (cópia)` });
    const ss = await db.planSlots.where('dayId').equals(d.id).toArray();
    await db.planSlots.bulkAdd(ss.map(s => ({ ...s, id: uid(), dayId: id })));
    return id;
  });
}

export async function deleteDay(id: string) {
  await db.transaction('rw', db.planDays, db.planSlots, async () => {
    await db.planSlots.where('dayId').equals(id).delete();
    await db.planDays.delete(id);
  });
}

export async function addSlot(dayId: string, exerciseId: string) {
  return db.transaction('rw', db.planSlots, async () => {
    const ss = await db.planSlots.where('dayId').equals(dayId).toArray();
    const id = uid();
    await db.planSlots.add({ id, dayId, exerciseId, order: nextOrder(ss), sets: 3, repMin: 8, repMax: 12, rirTarget: 2, restSec: 120 });
    return id;
  });
}

/** Troca a posição de um item com o vizinho (dir −1 = acima). Normaliza a ordem para 0..n-1. */
export async function moveItem(table: 'planDays' | 'planSlots', id: string, dir: -1 | 1) {
  const t = db[table];
  await db.transaction('rw', t, async () => {
    const item = await t.get(id);
    if (!item) return;
    const parentKey = table === 'planDays' ? 'planId' : 'dayId';
    const parent = (item as unknown as Record<string, string>)[parentKey];
    const xs = (await t.where(parentKey).equals(parent).toArray()).sort((a, b) => a.order - b.order);
    const i = xs.findIndex(x => x.id === id), j = i + dir;
    if (j < 0 || j >= xs.length) return;
    [xs[i], xs[j]] = [xs[j], xs[i]];
    await Promise.all(xs.map((x, k) => (x.order !== k ? t.update(x.id, { order: k }) : null)));
  });
}

export interface PlanTemplate {
  name: string;
  weeks: number;
  days: { name: string; slots: Omit<PlanSlot, 'id' | 'dayId' | 'order'>[] }[];
}

/** Cria (e ativa) um plano completo numa só transação: ou fica tudo gravado ou nada. */
export async function createPlanFromTemplate(t: PlanTemplate): Promise<string> {
  const name = t.name.trim();
  if (!name) throw new Error('Dá um nome ao plano.');
  if (!Number.isInteger(t.weeks) || t.weeks < 1 || t.weeks > 16) throw new Error('Semanas entre 1 e 16.');
  if (t.days.length < 1 || t.days.length > 7) throw new Error('Entre 1 e 7 dias.');
  const id = uid();
  await db.transaction('rw', db.plans, db.planDays, db.planSlots, db.exercises, async () => {
    const ids = new Set(await db.exercises.toCollection().primaryKeys());
    for (const d of t.days) for (const s of d.slots) if (!ids.has(s.exerciseId)) throw new Error(`Exercício em falta na biblioteca: ${s.exerciseId}`);
    await db.plans.toCollection().modify({ active: 0 });
    await db.plans.add({ id, name, active: 1, weeks: t.weeks, startedAt: Date.now() });
    for (const [order, d] of t.days.entries()) {
      const dayId = uid();
      await db.planDays.add({ id: dayId, planId: id, order, name: d.name.trim() || `Dia ${order + 1}` });
      await db.planSlots.bulkAdd(d.slots.map((s, i) => ({ ...s, id: uid(), dayId, order: i })));
    }
  });
  return id;
}
