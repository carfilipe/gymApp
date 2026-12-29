import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, EXAMPLE_PLAN_NAME, exportBackup, ForjaDB, importBackup, migrateBackup, setsToCsv, validateBackup } from './db';
import type { Backup } from './types';
import { currentBodyweight, deleteSet, finishSession, lastSetsFor, logSet, setBodyweight, nextDay, openSession, recentSessionSets, restoreSet, startSession, deleteSession } from './actions';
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
    const W = 7 * 86_400_000;
    await db.plans.update(pid, { startedAt: Date.now() - 5 * W });
    const day = (await db.planDays.where('planId').equals(pid).first())!;
    // Treinou em 3 semanas (com 2 semanas de férias pelo meio): o mesociclo vai na 4.ª = deload.
    // Pelo calendário seriam 6 semanas → semana 2, e o deload tinha sido "saltado".
    for (const k of [5, 3, 1]) {
      const t = Date.now() - k * W;
      await db.sessions.add({ id: `old${k}`, planDayId: day.id, name: 'A', startedAt: t, endedAt: t + 3_600_000, exerciseOrder: [] });
    }
    const sid = await startSession(day);
    expect((await db.sessions.get(sid))!.deload).toBe(1);
    await finishSession(sid);
    await db.plans.update(pid, { startedAt: Date.now() });
    const s2 = await startSession(day);
    expect((await db.sessions.get(s2))!.deload).toBe(0);
  });
});

describe('migração v2 → v3 (peso corporal)', () => {
  it('abre uma BD v2 com dados sem perder nada e cria a tabela de pesos', async () => {
    const d = new Dexie('mig-c');
    d.version(1).stores({
      exercises: 'id, name, muscle, archived', plans: 'id, active', planDays: 'id, planId, [planId+order]',
      planSlots: 'id, dayId, exerciseId, [dayId+order]', sessions: 'id, startedAt, endedAt, planDayId',
      sets: 'id, sessionId, exerciseId, doneAt, [exerciseId+doneAt], [sessionId+exerciseId]'
    });
    d.version(2).stores({ media: 'id, exerciseId' });
    await d.table('plans').add({ id: 'p', name: 'Meu', active: 1, weeks: 5, startedAt: 0 });
    await d.table('sessions').add({ id: 's', name: 'A', startedAt: 1, endedAt: 2, exerciseOrder: ['elevacoes'] });
    await d.table('sets').add({ id: 'x', sessionId: 's', exerciseId: 'elevacoes', setIndex: 0, kind: 'work', kg: 10, reps: 8, rir: 2, doneAt: 1 });
    d.close();
    const n = new ForjaDB('mig-c'); await n.open();
    expect(n.verno).toBe(3);
    expect(await n.plans.count()).toBe(1);
    const set = (await n.sets.get('x'))!;
    expect(set.kg).toBe(10);
    expect(set.bodyKg).toBeUndefined();
    expect(await n.bodyweights.count()).toBe(0);
    n.close(); await Dexie.delete('mig-c');
  });
});

describe('peso corporal', () => {
  it('a série de um exercício de peso corporal guarda o peso em vigor; as outras não', async () => {
    await setBodyweight(80, Date.now() - 1000);
    const s = await startSession();
    const a = await logSet({ sessionId: s, exerciseId: 'elevacoes', kind: 'work', kg: 10, reps: 6, rir: 1 });
    const b = await logSet({ sessionId: s, exerciseId: 'supino-barra', kind: 'work', kg: 80, reps: 6, rir: 1 });
    expect(a.bodyKg).toBe(80);
    expect(b.bodyKg).toBeUndefined();
    // mudar o peso depois não reescreve o histórico
    await setBodyweight(78);
    expect((await db.sets.get(a.id))!.bodyKg).toBe(80);
  });
  it('um registo por dia: o do mesmo dia é substituído; valores absurdos são recusados', async () => {
    await setBodyweight(80);
    await setBodyweight(79.5);
    expect(await db.bodyweights.count()).toBe(1);
    expect(await currentBodyweight()).toBe(79.5);
    await expect(setBodyweight(7.95)).rejects.toThrow();
  });
  it('sem peso registado, a série fica só com o lastro', async () => {
    const s = await startSession();
    const a = await logSet({ sessionId: s, exerciseId: 'dips', kind: 'work', kg: 0, reps: 10, rir: 2 });
    expect(a.bodyKg).toBeUndefined();
  });
  it('o backup leva os pesos e o bodyKg das séries', async () => {
    await setBodyweight(80, Date.now() - 1000);
    const s = await startSession();
    await logSet({ sessionId: s, exerciseId: 'elevacoes', kind: 'work', kg: 5, reps: 6, rir: 1 });
    const b = JSON.parse(JSON.stringify(await exportBackup()));
    expect(b.schema).toBe(3);
    await importBackup(b);
    expect(await db.bodyweights.count()).toBe(1);
    expect((await db.sets.toArray())[0].bodyKg).toBe(80);
  });
});

describe('backup: integridade e versões antigas', () => {
  const base = async (): Promise<Backup> => {
    await mkPlan();
    const s = await startSession();
    await logSet({ sessionId: s, exerciseId: 'supino-barra', kind: 'work', kg: 80, reps: 5, rir: 2 });
    await finishSession(s);
    return JSON.parse(JSON.stringify(await exportBackup()));
  };
  it('recusa séries sem treino, exercícios inexistentes e dias/slots órfãos', async () => {
    const b = await base();
    const set = b.sets[0];
    expect(() => validateBackup({ ...b, sets: [{ ...set, sessionId: 'nao-existe' }] })).toThrow(/sem treino/);
    expect(() => validateBackup({ ...b, sets: [{ ...set, exerciseId: 'nao-existe' }] })).toThrow(/não existe/);
    expect(() => validateBackup({ ...b, planDays: [{ ...b.planDays[0], planId: 'x' }] })).toThrow(/sem plano/);
    expect(() => validateBackup({ ...b, sessions: [...b.sessions, b.sessions[0]] })).toThrow(/duplicados/);
    expect(() => validateBackup({ ...b, sessions: [{ ...b.sessions[0], startedAt: 'ontem' as unknown as number }] })).toThrow(/treinos inválidos/);
    expect(() => validateBackup({ ...b, bodyweights: [{ id: 'w', date: 0, kg: -1 }] })).toThrow(/pesos/);
    expect(() => validateBackup(b)).not.toThrow();
  });
  it('um backup inválido não toca nos dados nem cria cópia', async () => {
    const b = await base();
    const before = await db.sets.count();
    await expect(importBackup({ ...b, sets: [{ ...b.sets[0], sessionId: 'x' }] })).rejects.toThrow();
    expect(await db.sets.count()).toBe(before);
    expect(await listSnapshots()).toHaveLength(0);
  });
  it('backup v2 (sem pesos) importa e fica no esquema atual', async () => {
    const b = await base();
    const { bodyweights: _drop, ...v2 } = { ...b, schema: 2 };
    void _drop;
    await importBackup(v2);
    expect(await db.sets.count()).toBe(1);
    expect(await db.bodyweights.count()).toBe(0);
    expect(migrateBackup(v2 as Backup).schema).toBe(3);
  });
  it('backup v1 passa pela mesma regra da migração: o plano de exemplo nunca usado sai', async () => {
    const b = await base();
    const v1: Backup = { ...b, schema: 1,
      plans: [...b.plans, { id: 'ex', name: EXAMPLE_PLAN_NAME, active: 0, weeks: 5, startedAt: 0 }],
      planDays: [...b.planDays, { id: 'exd', planId: 'ex', order: 0, name: 'Push A' }],
      planSlots: [...b.planSlots, { id: 'exs', dayId: 'exd', exerciseId: 'supino-barra', order: 0, sets: 3, repMin: 6, repMax: 10, rirTarget: 2, restSec: 120 }] };
    const m = migrateBackup(v1);
    expect(m.plans.some(p => p.id === 'ex')).toBe(false);
    expect(m.planSlots.some(s => s.id === 'exs')).toBe(false);
    expect(m.plans.length).toBe(b.plans.length);
    // usado → fica
    const used = migrateBackup({ ...v1, sessions: [...v1.sessions, { id: 'u', planDayId: 'exd', name: 'Push A', startedAt: 1, endedAt: 2, exerciseOrder: [] }] });
    expect(used.plans.some(p => p.id === 'ex')).toBe(true);
  });
});
