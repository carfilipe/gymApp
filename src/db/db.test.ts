import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, EXAMPLE_PLAN_NAME, exportBackup, ForjaDB, importBackup, setsToCsv, validateBackup } from './db';
import { deleteSet, finishSession, lastSetsFor, logSet, nextDay, openSession, recentSessionSets, restoreSet, startSession, deleteSession } from './actions';
import { getSnapshot, listSnapshots, MAX_SNAPSHOTS, snapshotDb } from './snapshots';
import { SCHEMA_VERSION } from './db';
import { activatePlan, addDay, addSlot, createPlan, createPlanFromTemplate, deleteDay, deletePlan, duplicateDay, duplicatePlan, moveItem } from './planActions';
import { DEFAULT_ANSWERS, generatePlan } from '../domain/generator';
import { LIBRARY } from './seed';
import { LIBRARY_IDS, seedLibrary } from './seed';

beforeEach(async () => {
  db.close();
  await db.delete();
  await db.open();
  await seedLibrary();
  await snapshotDb.snapshots.clear();
});

const mkPlan = () => createPlan({ name: 'Teste', weeks: 4, days: ['A', 'B', 'C'] });

describe('biblioteca', () => {
  it('semeia todos os exercícios e não duplica ao repetir', async () => {
    await seedLibrary();
    expect(await db.exercises.count()).toBe(LIBRARY_IDS.length);
  });
  it('não cria nenhum plano de exemplo', async () => {
    expect(await db.plans.count()).toBe(0);
  });
  it('não reescreve exercícios editados pelo utilizador', async () => {
    await db.exercises.update('supino-barra', { increment: 1 });
    await seedLibrary();
    expect((await db.exercises.get('supino-barra'))!.increment).toBe(1);
  });
});

describe('planos', () => {
  it('cria plano ativo com dias em ordem e desativa os outros', async () => {
    const a = await mkPlan();
    const b = await createPlan({ name: 'Outro', weeks: 5, days: ['X'] });
    expect((await db.plans.get(a))!.active).toBe(0);
    expect((await db.plans.get(b))!.active).toBe(1);
    const days = await db.planDays.where('planId').equals(a).sortBy('order');
    expect(days.map(d => d.name)).toEqual(['A', 'B', 'C']);
  });
  it('valida entradas', async () => {
    await expect(createPlan({ name: ' ', weeks: 4, days: ['A'] })).rejects.toThrow();
    await expect(createPlan({ name: 'x', weeks: 0, days: ['A'] })).rejects.toThrow();
    await expect(createPlan({ name: 'x', weeks: 4, days: [] })).rejects.toThrow();
    await expect(createPlan({ name: 'x', weeks: 4, days: Array(8).fill('d') })).rejects.toThrow();
  });
  it('ordem continua correta após apagar e adicionar dias', async () => {
    const p = await mkPlan();
    const days = await db.planDays.where('planId').equals(p).sortBy('order');
    await deleteDay(days[0].id);
    await addDay(p, 'D');
    const after = await db.planDays.where('planId').equals(p).sortBy('order');
    expect(new Set(after.map(d => d.order)).size).toBe(after.length);
    expect(after.map(d => d.name)).toEqual(['B', 'C', 'D']);
  });
  it('mover exercícios troca e normaliza a ordem', async () => {
    const p = await mkPlan();
    const [d] = await db.planDays.where('planId').equals(p).sortBy('order');
    const s1 = await addSlot(d.id, 'supino-barra');
    await addSlot(d.id, 'peck-deck');
    await moveItem('planSlots', s1, 1);
    const ss = await db.planSlots.where('dayId').equals(d.id).sortBy('order');
    expect(ss.map(s => s.exerciseId)).toEqual(['peck-deck', 'supino-barra']);
    expect(ss.map(s => s.order)).toEqual([0, 1]);
    await moveItem('planSlots', s1, 1); // já é o último: não faz nada
    expect((await db.planSlots.get(s1))!.order).toBe(1);
  });
  it('duplicar dia copia os exercícios', async () => {
    const p = await mkPlan();
    const [d] = await db.planDays.where('planId').equals(p).sortBy('order');
    await addSlot(d.id, 'supino-barra');
    const copy = await duplicateDay(d);
    expect(await db.planSlots.where('dayId').equals(copy).count()).toBe(1);
  });
  it('apagar plano remove dias e exercícios, mantém histórico e ativa outro', async () => {
    const a = await mkPlan();
    const [d] = await db.planDays.where('planId').equals(a).sortBy('order');
    await addSlot(d.id, 'supino-barra');
    const sid = await startSession(d);
    await logSet({ sessionId: sid, exerciseId: 'supino-barra', kind: 'work', kg: 80, reps: 5, rir: 2 });
    await finishSession(sid);
    const b = await duplicatePlan((await db.plans.get(a))!);
    await activatePlan(a);
    await deletePlan(a);
    expect(await db.planDays.where('planId').equals(a).count()).toBe(0);
    expect(await db.planSlots.where('dayId').equals(d.id).count()).toBe(0);
    expect(await db.sets.count()).toBe(1);
    expect((await db.plans.get(b))!.active).toBe(1);
  });
});

describe('plano gerado', () => {
  it('grava o plano gerado completo e ativa-o', async () => {
    const old = await mkPlan();
    const g = generatePlan({ ...DEFAULT_ANSWERS, days: 4 }, LIBRARY, 0);
    const id = await createPlanFromTemplate(g);
    expect((await db.plans.get(id))?.active).toBe(1);
    expect((await db.plans.get(old))?.active).toBe(0);
    const days = await db.planDays.where('planId').equals(id).sortBy('order');
    expect(days.map(d => d.name)).toEqual(g.days.map(d => d.name));
    const slots = await db.planSlots.where('dayId').equals(days[0].id).sortBy('order');
    expect(slots.map(s => s.exerciseId)).toEqual(g.days[0].slots.map(s => s.exerciseId));
    expect(slots.map(s => s.order)).toEqual(slots.map((_, i) => i));
  });
  it('não grava nada se algum exercício não existir', async () => {
    await expect(createPlanFromTemplate({ name: 'X', weeks: 4, days: [{ name: 'A', slots: [{ exerciseId: 'nao-existe', sets: 3, repMin: 8, repMax: 12, rirTarget: 2, restSec: 90 }] }] }))
      .rejects.toThrow(/em falta/);
    expect(await db.plans.count()).toBe(0);
    expect(await db.planDays.count()).toBe(0);
  });
});

describe('treino', () => {
  it('rotação de dias: segue para o dia a seguir ao último concluído', async () => {
    const p = await mkPlan();
    const days = await db.planDays.where('planId').equals(p).sortBy('order');
    expect((await nextDay())!.id).toBe(days[0].id);
    const s = await startSession(days[2]);
    await logSet({ sessionId: s, exerciseId: 'supino-barra', kind: 'work', kg: 50, reps: 5, rir: 2 });
    await finishSession(s);
    expect((await nextDay())!.id).toBe(days[0].id);
  });
  it('só existe um treino aberto de cada vez', async () => {
    const a = await startSession();
    const b = await startSession();
    expect(b).toBe(a);
    expect((await openSession())!.id).toBe(a);
  });
  it('apagar série renumera as restantes', async () => {
    const s = await startSession();
    const x = await logSet({ sessionId: s, exerciseId: 'peck-deck', kind: 'work', kg: 50, reps: 10, rir: 1 });
    await logSet({ sessionId: s, exerciseId: 'peck-deck', kind: 'work', kg: 50, reps: 9, rir: 1 });
    await deleteSet(x.id);
    const rest = await db.sets.where('sessionId').equals(s).toArray();
    expect(rest.map(r => r.setIndex)).toEqual([0]);
  });
  it('terminar sem séries descarta o treino', async () => {
    const s = await startSession();
    expect(await finishSession(s)).toBe(false);
    expect(await db.sessions.get(s)).toBeUndefined();
  });
  it('lastSetsFor ignora a sessão atual e devolve a anterior mais recente', async () => {
    const s1 = await startSession();
    await logSet({ sessionId: s1, exerciseId: 'peck-deck', kind: 'work', kg: 40, reps: 10, rir: 1 });
    await finishSession(s1);
    const s2 = await startSession();
    await logSet({ sessionId: s2, exerciseId: 'peck-deck', kind: 'work', kg: 45, reps: 10, rir: 1 });
    const last = await lastSetsFor('peck-deck', s2);
    expect(last.map(x => x.kg)).toEqual([40]);
  });
});

describe('backup', () => {
  it('exporta e importa sem perder dados', async () => {
    await mkPlan();
    const s = await startSession();
    await logSet({ sessionId: s, exerciseId: 'supino-barra', kind: 'work', kg: 82.5, reps: 5, rir: 2 });
    await finishSession(s, 'nota');
    const b = JSON.parse(JSON.stringify(await exportBackup()));
    await db.sets.clear();
    await importBackup(b);
    expect(await db.sets.count()).toBe(1);
    expect((await db.sessions.get(s))!.notes).toBe('nota');
  });
  it('rejeita ficheiros inválidos sem tocar nos dados', async () => {
    const before = await db.exercises.count();
    await expect(importBackup({ app: 'outra' })).rejects.toThrow();
    await expect(importBackup({ app: 'forja', schema: 99 })).rejects.toThrow();
    const b = await exportBackup();
    expect(() => validateBackup({ ...b, sets: [{ id: 'x', kg: 'pesado' }] })).toThrow();
    expect(await db.exercises.count()).toBe(before);
  });
  it('CSV escapa separadores e aspas', () => {
    const csv = setsToCsv(
      [{ id: '1', sessionId: 's', exerciseId: 'e', setIndex: 0, kind: 'work', kg: 82.5, reps: 5, rir: 2, doneAt: 0 }],
      [{ id: 's', name: 'Push; "A"', startedAt: 0, exerciseOrder: [] }],
      [{ id: 'e', name: 'Supino', muscle: 'Peito', equipment: 'Barra', increment: 2.5 }]
    );
    expect(csv.split('\n')[1]).toContain('"Push; ""A"""');
    expect(csv.split('\n')[1]).toContain('82,5');
  });
});

describe('migração v1 → v2', () => {
  const v1 = (name: string) => {
    const d = new Dexie(name);
    d.version(1).stores({
      exercises: 'id, name, muscle, archived', plans: 'id, active', planDays: 'id, planId, [planId+order]',
      planSlots: 'id, dayId, exerciseId, [dayId+order]', sessions: 'id, startedAt, endedAt, planDayId',
      sets: 'id, sessionId, exerciseId, doneAt, [exerciseId+doneAt], [sessionId+exerciseId]'
    });
    return d;
  };
  it('remove o plano de exemplo nunca usado', async () => {
    const old = v1('mig-a');
    await old.table('plans').add({ id: 'p', name: EXAMPLE_PLAN_NAME, active: 1, weeks: 5, startedAt: 0 });
    await old.table('planDays').add({ id: 'd', planId: 'p', order: 0, name: 'Push A' });
    await old.table('planSlots').add({ id: 's', dayId: 'd', exerciseId: 'x', order: 0 });
    old.close();
    const n = new ForjaDB('mig-a'); await n.open();
    expect(await n.plans.count()).toBe(0);
    expect(await n.planSlots.count()).toBe(0);
    expect(await n.media.count()).toBe(0);
    n.close(); await Dexie.delete('mig-a');
  });
  it('mantém o plano de exemplo se já tiver treinos', async () => {
    const old = v1('mig-b');
    await old.table('plans').add({ id: 'p', name: EXAMPLE_PLAN_NAME, active: 1, weeks: 5, startedAt: 0 });
    await old.table('planDays').add({ id: 'd', planId: 'p', order: 0, name: 'Push A' });
    await old.table('sessions').add({ id: 'x', planDayId: 'd', name: 'Push A', startedAt: 1, endedAt: 2, exerciseOrder: [] });
    old.close();
    const n = new ForjaDB('mig-b'); await n.open();
    expect(await n.plans.count()).toBe(1);
    n.close(); await Dexie.delete('mig-b');
  });
});

describe('cópias automáticas antes de restaurar', () => {
  const withSession = async () => {
    const sid = await startSession();
    await logSet({ sessionId: sid, exerciseId: 'supino-barra', kind: 'work', kg: 80, reps: 8, rir: 2 });
    await finishSession(sid);
    return sid;
  };
  it('guarda o estado atual antes de substituir e permite repô-lo', async () => {
    const sid = await withSession();
    const empty = { ...(await exportBackup()), sessions: [], sets: [], plans: [], planDays: [], planSlots: [] };
    await importBackup(empty);
    expect(await db.sessions.count()).toBe(0);
    const [snap] = await listSnapshots();
    expect(snap).toMatchObject({ sessions: 1, sets: 1 });
    expect((snap as { data?: unknown }).data).toBeUndefined();
    const full = await getSnapshot(snap.id!);
    await importBackup(full!.data);
    expect(await db.sessions.get(sid)).toBeTruthy();
    expect(await db.sets.count()).toBe(1);
    // repor também guardou o estado vazio anterior? não: estava vazio, não há nada a guardar
    expect(await listSnapshots()).toHaveLength(1);
  });
  it('não cria cópia quando a BD está vazia', async () => {
    await importBackup(await exportBackup());
    expect(await listSnapshots()).toHaveLength(0);
  });
  it(`mantém só as ${MAX_SNAPSHOTS} mais recentes`, async () => {
    await withSession();
    const b = await exportBackup();
    for (let i = 0; i < MAX_SNAPSHOTS + 2; i++) await importBackup(b);
    expect(await listSnapshots()).toHaveLength(MAX_SNAPSHOTS);
  });
  it('backup inválido não cria cópia nem toca nos dados', async () => {
    await withSession();
    await expect(importBackup({ app: 'outra' })).rejects.toThrow();
    expect(await listSnapshots()).toHaveLength(0);
    expect(await db.sessions.count()).toBe(1);
  });
});

describe('desfazer apagar série', () => {
  it('repõe a série com o mesmo id e a numeração certa', async () => {
    let t = 1_000_000;
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => (t += 1000));
    const sid = await startSession();
    const a = await logSet({ sessionId: sid, exerciseId: 'supino-barra', kind: 'work', kg: 80, reps: 8, rir: 2 });
    const b = await logSet({ sessionId: sid, exerciseId: 'supino-barra', kind: 'work', kg: 80, reps: 7, rir: 1 });
    await logSet({ sessionId: sid, exerciseId: 'supino-barra', kind: 'work', kg: 80, reps: 6, rir: 0 });
    await deleteSet(b.id);
    await restoreSet(b);
    const xs = await db.sets.where('sessionId').equals(sid).sortBy('setIndex');
    expect(xs.map(x => x.reps)).toEqual([8, 7, 6]);
    expect(xs.map(x => x.setIndex)).toEqual([0, 1, 2]);
    expect(xs[0].id).toBe(a.id);
    spy.mockRestore();
  });
  it('não repõe se o treino já não existe', async () => {
    const sid = await startSession();
    const a = await logSet({ sessionId: sid, exerciseId: 'supino-barra', kind: 'work', kg: 80, reps: 8, rir: 2 });
    await deleteSession(sid);
    await restoreSet(a);
    expect(await db.sets.count()).toBe(0);
  });
});

describe('esquema', () => {
  it('a última versão declarada é SCHEMA_VERSION', () => {
    expect(db.verno).toBe(SCHEMA_VERSION);
  });
});

describe('base da progressão', () => {
  it('recentSessionSets ignora a sessão atual, sessões de deload e devolve as 2 últimas', async () => {
    let t = 2_000_000;
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => (t += 60_000));
    const mk = async (kg: number, deload: 0 | 1) => {
      const sid = await startSession();
      await db.sessions.update(sid, { deload });
      await logSet({ sessionId: sid, exerciseId: 'supino-barra', kind: 'work', kg, reps: 8, rir: 2 });
      await finishSession(sid);
      return sid;
    };
    await mk(80, 0); await mk(82.5, 0); await mk(60, 1);
    const cur = await startSession();
    await logSet({ sessionId: cur, exerciseId: 'supino-barra', kind: 'work', kg: 85, reps: 8, rir: 2 });
    const r = await recentSessionSets('supino-barra', cur, 2);
    expect(r.map(x => x[0].kg)).toEqual([82.5, 80]);
    spy.mockRestore();
  });
  it('sessão iniciada na semana de deload fica marcada', async () => {
    const pid = await createPlan({ name: 'D', weeks: 4, days: ['A'] });
    await db.plans.update(pid, { startedAt: Date.now() - 21 * 86_400_000 });
    const day = (await db.planDays.where('planId').equals(pid).first())!;
    const sid = await startSession(day);
    expect((await db.sessions.get(sid))!.deload).toBe(1);
    await finishSession(sid);
    await db.plans.update(pid, { startedAt: Date.now() });
    const s2 = await startSession(day);
    expect((await db.sessions.get(s2))!.deload).toBe(0);
  });
});
