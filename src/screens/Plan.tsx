import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { ExercisePicker } from '../components/ExercisePicker';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { db, uid } from '../db/db';
import type { Plan, PlanDay, PlanSlot } from '../db/types';
import { fmtClock } from '../domain/format';
import { mesoWeek } from '../domain/stats';

export function PlanScreen() {
  const data = useLiveQuery(async () => {
    const plans = await db.plans.toArray();
    const plan = plans.find(p => p.active === 1);
    const days = plan ? await db.planDays.where('planId').equals(plan.id).sortBy('order') : [];
    const slots = await db.planSlots.where('dayId').anyOf(days.map(d => d.id)).toArray();
    const ex = new Map((await db.exercises.toArray()).map(e => [e.id, e]));
    return { plans, plan, days, slots, ex };
  }, []);
  const [editSlot, setEditSlot] = useState<PlanSlot | null>(null);
  const [addTo, setAddTo] = useState<PlanDay | null>(null);
  const [editDay, setEditDay] = useState<PlanDay | null>(null);
  const [editPlan, setEditPlan] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);

  if (!data) return <main className="screen with-tabs" />;
  const { plans, plan, days, slots, ex } = data;

  const daySlots = (d: PlanDay) => slots.filter(s => s.dayId === d.id).sort((a, b) => a.order - b.order);

  const addDay = async () => {
    if (!plan) return;
    await db.planDays.add({ id: uid(), planId: plan.id, order: days.length, name: `Dia ${days.length + 1}` });
  };
  const moveDay = async (d: PlanDay, dir: -1 | 1) => {
    const o = days.findIndex(x => x.id === d.id), t = days[o + dir];
    if (!t) return;
    await db.transaction('rw', db.planDays, async () => { await db.planDays.update(d.id, { order: t.order }); await db.planDays.update(t.id, { order: d.order }); });
  };
  const addSlot = async (d: PlanDay, exerciseId: string) => {
    await db.planSlots.add({ id: uid(), dayId: d.id, exerciseId, order: daySlots(d).length, sets: 3, repMin: 8, repMax: 12, rirTarget: 2, restSec: 120 });
    setAddTo(null);
  };

  return (
    <main className="screen with-tabs">
      <div className="row between">
        <div className="col" style={{ gap: 2 }}>
          <span className="eyebrow">{plan ? `Semana ${mesoWeek(plan.startedAt, plan.weeks, Date.now())} de ${plan.weeks}` : 'Sem plano'}</span>
          <h1 className="title">Plano</h1>
        </div>
        <button className="btn sm" onClick={() => setPlansOpen(true)}>Planos</button>
      </div>

      {plan ? (
        <>
          <button className="card" style={{ textAlign: 'left' }} onClick={() => setEditPlan(true)}>
            <div className="row between"><span className="h2">{plan.name}</span><Icon name="edit" size={18} /></div>
            <span className="text-2" style={{ fontSize: 13 }}>{days.length} dias em rotação · mesociclo de {plan.weeks} semanas</span>
          </button>

          {days.map((d, i) => (
            <section key={d.id} className="col">
              <div className="row between">
                <button className="btn ghost sm" style={{ padding: 0, border: 'none' }} onClick={() => setEditDay(d)}>
                  <span className="label" style={{ color: 'var(--accent)' }}>Dia {i + 1} · </span><span className="h2" style={{ fontSize: 20 }}>{d.name}</span>
                </button>
                <div className="row" style={{ gap: 4 }}>
                  <button className="icon-btn" style={{ border: 'none' }} aria-label="Subir dia" disabled={i === 0} onClick={() => moveDay(d, -1)}><Icon name="up" size={18} /></button>
                  <button className="icon-btn" style={{ border: 'none' }} aria-label="Descer dia" disabled={i === days.length - 1} onClick={() => moveDay(d, 1)}><Icon name="down" size={18} /></button>
                </div>
              </div>
              <div className="list">
                {daySlots(d).map(s => (
                  <button key={s.id} className="list-item" onClick={() => setEditSlot(s)}>
                    <div className="col grow" style={{ gap: 2 }}>
                      <span>{ex.get(s.exerciseId)?.name ?? 'Exercício removido'}</span>
                      <span className="muted" style={{ fontSize: 13 }}>{s.sets} × {s.repMin}–{s.repMax} · RIR {s.rirTarget} · {fmtClock(s.restSec)}</span>
                    </div>
                    <Icon name="next" size={18} />
                  </button>
                ))}
                <button className="list-item accent" onClick={() => setAddTo(d)}><Icon name="plus" size={18} />Adicionar exercício</button>
              </div>
            </section>
          ))}
          <button className="btn" onClick={addDay}><Icon name="plus" size={18} />Adicionar dia</button>
        </>
      ) : (
        <div className="card"><span className="text-2">Não há plano ativo.</span><button className="btn primary" onClick={() => setPlansOpen(true)}>Criar plano</button></div>
      )}

      <ExercisePicker open={!!addTo} onClose={() => setAddTo(null)} onPick={e => addTo && addSlot(addTo, e.id)} />
      {editSlot && <SlotSheet slot={editSlot} name={ex.get(editSlot.exerciseId)?.name ?? ''} siblings={slots.filter(s => s.dayId === editSlot.dayId).sort((a, b) => a.order - b.order)} onClose={() => setEditSlot(null)} />}
      {editDay && <DaySheet day={editDay} onClose={() => setEditDay(null)} />}
      {editPlan && plan && <PlanSheet plan={plan} onClose={() => setEditPlan(false)} />}
      <PlansSheet open={plansOpen} plans={plans} onClose={() => setPlansOpen(false)} />
    </main>
  );
}

function Num({ label, value, onChange, min = 0, max = 999 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <label className="field"><span>{label}</span>
      <input className="input" inputMode="numeric" value={Number.isFinite(value) ? value : ''} onChange={e => {
        const n = parseInt(e.target.value, 10);
        onChange(Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : NaN);
      }} />
    </label>
  );
}

function SlotSheet({ slot, name, siblings, onClose }: { slot: PlanSlot; name: string; siblings: PlanSlot[]; onClose: () => void }) {
  const [s, setS] = useState(slot);
  const [err, setErr] = useState('');
  const [swap, setSwap] = useState(false);
  const set = <K extends keyof PlanSlot>(k: K, v: PlanSlot[K]) => setS({ ...s, [k]: v });
  const save = async () => {
    if ([s.sets, s.repMin, s.repMax, s.rirTarget, s.restSec].some(n => !Number.isFinite(n))) return setErr('Preenche todos os campos.');
    if (s.sets < 1) return setErr('Pelo menos 1 série.');
    if (s.repMin > s.repMax) return setErr('Reps mínimas maiores que as máximas.');
    await db.planSlots.put(s); onClose();
  };
  const move = async (dir: -1 | 1) => {
    const i = siblings.findIndex(x => x.id === slot.id), t = siblings[i + dir];
    if (!t) return;
    await db.transaction('rw', db.planSlots, async () => { await db.planSlots.update(slot.id, { order: t.order }); await db.planSlots.update(t.id, { order: slot.order }); });
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={name}>
      <div className="grid3">
        <Num label="Séries" value={s.sets} min={1} max={12} onChange={v => set('sets', v)} />
        <Num label="Reps mín." value={s.repMin} min={1} max={100} onChange={v => set('repMin', v)} />
        <Num label="Reps máx." value={s.repMax} min={1} max={100} onChange={v => set('repMax', v)} />
      </div>
      <div className="grid2">
        <Num label="RIR alvo" value={s.rirTarget} max={5} onChange={v => set('rirTarget', v)} />
        <Num label="Descanso (s)" value={s.restSec} max={900} onChange={v => set('restSec', v)} />
      </div>
      <label className="field"><span>Notas (técnica, setup, máquina…)</span>
        <input className="input" value={s.notes ?? ''} onChange={e => set('notes', e.target.value)} />
      </label>
      {err && <span style={{ color: 'var(--danger)' }}>{err}</span>}
      <button className="btn primary" onClick={save}>Guardar</button>
      <div className="grid3">
        <button className="btn sm" onClick={() => move(-1)}><Icon name="up" size={16} />Subir</button>
        <button className="btn sm" onClick={() => move(1)}><Icon name="down" size={16} />Descer</button>
        <button className="btn sm" onClick={() => setSwap(true)}><Icon name="swap" size={16} />Trocar</button>
      </div>
      <button className="btn danger" onClick={async () => { await db.planSlots.delete(slot.id); onClose(); }}><Icon name="trash" size={18} />Remover do dia</button>
      <ExercisePicker open={swap} onClose={() => setSwap(false)} onPick={async e => { await db.planSlots.update(slot.id, { exerciseId: e.id }); onClose(); }} />
    </Sheet>
  );
}

function DaySheet({ day, onClose }: { day: PlanDay; onClose: () => void }) {
  const [name, setName] = useState(day.name);
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet open onClose={onClose} title="Dia do plano">
      <label className="field"><span>Nome</span><input className="input" value={name} onChange={e => setName(e.target.value)} /></label>
      <button className="btn primary" onClick={async () => { await db.planDays.update(day.id, { name: name.trim() || day.name }); onClose(); }}>Guardar</button>
      {confirm ? (
        <button className="btn danger" onClick={async () => {
          await db.transaction('rw', db.planDays, db.planSlots, async () => { await db.planSlots.where('dayId').equals(day.id).delete(); await db.planDays.delete(day.id); });
          onClose();
        }}>Confirmar: apagar dia (o histórico mantém-se)</button>
      ) : <button className="btn danger" onClick={() => setConfirm(true)}><Icon name="trash" size={18} />Apagar dia</button>}
    </Sheet>
  );
}

function PlanSheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const [name, setName] = useState(plan.name);
  const [weeks, setWeeks] = useState(plan.weeks);
  return (
    <Sheet open onClose={onClose} title="Plano">
      <label className="field"><span>Nome</span><input className="input" value={name} onChange={e => setName(e.target.value)} /></label>
      <Num label="Semanas do mesociclo (inclui deload)" value={weeks} min={1} max={16} onChange={setWeeks} />
      <button className="btn primary" onClick={async () => { await db.plans.update(plan.id, { name: name.trim() || plan.name, weeks: Number.isFinite(weeks) ? weeks : plan.weeks }); onClose(); }}>Guardar</button>
      <button className="btn" onClick={async () => { await db.plans.update(plan.id, { startedAt: Date.now() }); onClose(); }}>Reiniciar mesociclo (semana 1 a partir de hoje)</button>
    </Sheet>
  );
}

function PlansSheet({ open, plans, onClose }: { open: boolean; plans: Plan[]; onClose: () => void }) {
  const activate = async (id: string) => {
    await db.transaction('rw', db.plans, async () => { await db.plans.toCollection().modify({ active: 0 }); await db.plans.update(id, { active: 1 }); });
    onClose();
  };
  const create = async (copyFrom?: Plan) => {
    const id = uid();
    await db.transaction('rw', db.plans, db.planDays, db.planSlots, async () => {
      await db.plans.toCollection().modify({ active: 0 });
      await db.plans.add({ id, name: copyFrom ? `${copyFrom.name} (cópia)` : 'Novo plano', active: 1, weeks: copyFrom?.weeks ?? 5, startedAt: Date.now() });
      if (copyFrom) {
        const days = await db.planDays.where('planId').equals(copyFrom.id).toArray();
        for (const d of days) {
          const nd = uid();
          await db.planDays.add({ ...d, id: nd, planId: id });
          const ss = await db.planSlots.where('dayId').equals(d.id).toArray();
          await db.planSlots.bulkAdd(ss.map(s => ({ ...s, id: uid(), dayId: nd })));
        }
      }
    });
    onClose();
  };
  const active = plans.find(p => p.active === 1);
  return (
    <Sheet open={open} onClose={onClose} title="Planos">
      <div className="list">
        {plans.map(p => (
          <button key={p.id} className="list-item" onClick={() => activate(p.id)}>
            <span className="grow">{p.name}</span>{p.active === 1 && <span className="chip" style={{ color: 'var(--accent)' }}>ativo</span>}
          </button>
        ))}
      </div>
      <button className="btn" onClick={() => create()}>+ Novo plano vazio</button>
      {active && <button className="btn" onClick={() => create(active)}>Duplicar plano ativo</button>}
    </Sheet>
  );
}
