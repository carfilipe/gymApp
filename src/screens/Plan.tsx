import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { ExercisePicker } from '../components/ExercisePicker';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { toast } from '../components/Toast';
import { db } from '../db/db';
import { activatePlan, addDay, addSlot, createPlan, deleteDay, deletePlan, duplicateDay, duplicatePlan, moveItem } from '../db/planActions';
import type { Plan, PlanDay, PlanSlot } from '../db/types';
import { fmtClock } from '../domain/format';
import { isDeloadWeek } from '../domain/progression';
import { mesoWeek } from '../domain/stats';
import { go } from '../router';

export function PlanScreen() {
  const data = useLiveQuery(async () => {
    const plans = await db.plans.toArray();
    const plan = plans.find(p => p.active === 1);
    const days = plan ? await db.planDays.where('planId').equals(plan.id).sortBy('order') : [];
    const slots = days.length ? await db.planSlots.where('dayId').anyOf(days.map(d => d.id)).toArray() : [];
    const ex = new Map((await db.exercises.toArray()).map(e => [e.id, e]));
    return { plans, plan, days, slots, ex };
  }, []);
  const [editSlot, setEditSlot] = useState<PlanSlot | null>(null);
  const [addTo, setAddTo] = useState<PlanDay | null>(null);
  const [editDay, setEditDay] = useState<PlanDay | null>(null);
  const [editPlan, setEditPlan] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [wizard, setWizard] = useState(false);

  if (!data) return <main className="screen with-tabs" />;
  const { plans, plan, days, slots, ex } = data;
  const daySlots = (d: PlanDay) => slots.filter(s => s.dayId === d.id).sort((a, b) => a.order - b.order);
  const week = plan ? mesoWeek(plan.startedAt, plan.weeks, Date.now()) : 0;

  return (
    <main className="screen with-tabs">
      <div className="row between">
        <div className="col" style={{ gap: 2 }}>
          <span className="eyebrow">{plan ? `Semana ${week} de ${plan.weeks}${isDeloadWeek(week, plan.weeks) ? ' · deload' : ''}` : 'Planeamento'}</span>
          <h1 className="title">Plano</h1>
        </div>
        {plans.length > 0 && <button className="btn sm" onClick={() => setPlansOpen(true)}>Planos · {plans.length}</button>}
      </div>

      {!plan ? (
        <section className="card hero" style={{ alignItems: 'flex-start' }}>
          <span className="eyebrow">Começa aqui</span>
          <h2 className="h2">Cria o teu plano</h2>
          <span className="text-2 small">Responde a 9 perguntas (objetivo, dias, tempo, equipamento, prioridades, limitações) e o gerador monta um plano à tua medida, que depois podes editar. Ou cria do zero e escolhes tu cada exercício.</span>
          <button className="btn primary block" onClick={() => go('gerador')}><Icon name="calc" size={18} />Gerar plano à medida</button>
          <button className="btn block" onClick={() => setWizard(true)}><Icon name="plus" size={18} />Criar do zero</button>
        </section>
      ) : (
        <>
          <button className="card" onClick={() => setEditPlan(true)}>
            <div className="row between"><span className="h2">{plan.name}</span><Icon name="edit" size={18} /></div>
            <span className="text-2 small">{days.length} {days.length === 1 ? 'dia' : 'dias'} em rotação · mesociclo de {plan.weeks} semanas · {slots.length} exercícios</span>
            <div className="progress" aria-hidden="true">{Array.from({ length: plan.weeks }, (_, i) => <span key={i} className={i + 1 < week ? 'done' : i + 1 === week ? 'cur' : ''} />)}</div>
          </button>

          {days.map((d, i) => (
            <section key={d.id} className="col" aria-label={d.name}>
              <div className="row between">
                <button className="btn link" style={{ gap: 6 }} onClick={() => setEditDay(d)} aria-label={`Opções do dia ${d.name}`}>
                  <span className="label accent">Dia {i + 1}</span><span className="h2" style={{ fontSize: 21 }}>{d.name}</span><Icon name="edit" size={15} />
                </button>
                <div className="row" style={{ gap: 2 }}>
                  <button className="icon-btn" style={{ border: 'none', background: 'none' }} aria-label={`Subir ${d.name}`} disabled={i === 0} onClick={() => moveItem('planDays', d.id, -1)}><Icon name="up" size={18} /></button>
                  <button className="icon-btn" style={{ border: 'none', background: 'none' }} aria-label={`Descer ${d.name}`} disabled={i === days.length - 1} onClick={() => moveItem('planDays', d.id, 1)}><Icon name="down" size={18} /></button>
                </div>
              </div>
              <div className="list">
                {daySlots(d).map((s, k) => (
                  <button key={s.id} className="list-item" onClick={() => setEditSlot(s)}>
                    <span className="avatar" aria-hidden="true">{k + 1}</span>
                    <div className="col grow" style={{ gap: 2 }}>
                      <span className="ellipsis">{ex.get(s.exerciseId)?.name ?? 'Exercício removido'}</span>
                      <span className="muted xs">{s.sets} × {s.repMin}–{s.repMax} · RIR {s.rirTarget} · {fmtClock(s.restSec)}{s.notes ? ' · nota' : ''}</span>
                    </div>
                    <Icon name="next" size={18} />
                  </button>
                ))}
                <button className="list-item accent" onClick={() => setAddTo(d)}><Icon name="plus" size={18} />Adicionar exercício</button>
              </div>
            </section>
          ))}
          <button className="btn" onClick={async () => { await addDay(plan.id); toast('Dia adicionado.'); }}><Icon name="plus" size={18} />Adicionar dia</button>
        </>
      )}

      <ExercisePicker open={!!addTo} onClose={() => setAddTo(null)} onPick={async e => { if (addTo) { await addSlot(addTo.id, e.id); toast(`${e.name} adicionado.`); } setAddTo(null); }} />
      {editSlot && <SlotSheet slot={editSlot} name={ex.get(editSlot.exerciseId)?.name ?? ''} onClose={() => setEditSlot(null)} />}
      {editDay && <DaySheet day={editDay} onClose={() => setEditDay(null)} />}
      {editPlan && plan && <PlanSheet plan={plan} onClose={() => setEditPlan(false)} />}
      <PlansSheet open={plansOpen} plans={plans} onClose={() => setPlansOpen(false)} onNew={() => { setPlansOpen(false); setWizard(true); }} />
      {wizard && <PlanWizard onClose={() => setWizard(false)} />}
    </main>
  );
}

function Num({ label, value, onChange, min = 0, max = 999, step = 1 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, n)));
  return (
    <div className="field"><span>{label}</span>
      <div className="row" style={{ gap: 6 }}>
        <button type="button" className="icon-btn" aria-label={`Menos ${label}`} onClick={() => set((Number.isFinite(value) ? value : min) - step)}>−</button>
        <input className="input" style={{ textAlign: 'center', minWidth: 0 }} inputMode="numeric" aria-label={label} value={Number.isFinite(value) ? value : ''}
          onChange={e => { const n = parseInt(e.target.value, 10); onChange(Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : NaN); }} />
        <button type="button" className="icon-btn" aria-label={`Mais ${label}`} onClick={() => set((Number.isFinite(value) ? value : min) + step)}>+</button>
      </div>
    </div>
  );
}

function SlotSheet({ slot, name, onClose }: { slot: PlanSlot; name: string; onClose: () => void }) {
  const [s, setS] = useState(slot);
  const [err, setErr] = useState('');
  const [swap, setSwap] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const set = <K extends keyof PlanSlot>(k: K, v: PlanSlot[K]) => setS({ ...s, [k]: v });
  const save = async () => {
    if ([s.sets, s.repMin, s.repMax, s.rirTarget, s.restSec].some(n => !Number.isFinite(n))) return setErr('Preenche todos os campos.');
    if (s.repMin > s.repMax) return setErr('As reps mínimas não podem ser maiores que as máximas.');
    await db.planSlots.put({ ...s, notes: s.notes?.trim() || undefined }); onClose();
  };
  return (
    <Sheet open onClose={onClose} title={name}>
      <div className="grid2">
        <Num label="Séries" value={s.sets} min={1} max={12} onChange={v => set('sets', v)} />
        <Num label="RIR alvo" value={s.rirTarget} max={5} onChange={v => set('rirTarget', v)} />
        <Num label="Reps mín." value={s.repMin} min={1} max={100} onChange={v => set('repMin', v)} />
        <Num label="Reps máx." value={s.repMax} min={1} max={100} onChange={v => set('repMax', v)} />
      </div>
      <div className="field"><span>Descanso</span>
        <div className="seg">{[60, 90, 120, 150, 180, 240].map(v => (
          <button key={v} aria-pressed={s.restSec === v} onClick={() => set('restSec', v)} style={{ fontSize: 13 }}>{fmtClock(v)}</button>
        ))}</div>
      </div>
      <label className="field"><span>Nota para este dia (técnica, tempo, setup)</span>
        <input className="input" value={s.notes ?? ''} onChange={e => set('notes', e.target.value)} placeholder="ex.: pausa de 1 s em baixo" />
      </label>
      {err && <span role="alert" style={{ color: 'var(--danger)' }}>{err}</span>}
      <button className="btn primary" onClick={save}>Guardar</button>
      <div className="grid3">
        <button className="btn sm" onClick={async () => { await moveItem('planSlots', slot.id, -1); onClose(); }}><Icon name="up" size={16} />Subir</button>
        <button className="btn sm" onClick={async () => { await moveItem('planSlots', slot.id, 1); onClose(); }}><Icon name="down" size={16} />Descer</button>
        <button className="btn sm" onClick={() => setSwap(true)}><Icon name="swap" size={16} />Trocar</button>
      </div>
      {confirmDel
        ? <button className="btn danger" onClick={async () => { await db.planSlots.delete(slot.id); onClose(); }}>Confirmar: remover do dia</button>
        : <button className="btn danger" onClick={() => setConfirmDel(true)}><Icon name="trash" size={18} />Remover do dia</button>}
      <ExercisePicker open={swap} onClose={() => setSwap(false)} onPick={async e => { await db.planSlots.update(slot.id, { exerciseId: e.id }); onClose(); }} />
    </Sheet>
  );
}

function DaySheet({ day, onClose }: { day: PlanDay; onClose: () => void }) {
  const [name, setName] = useState(day.name);
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet open onClose={onClose} title="Dia do plano">
      <label className="field"><span>Nome</span><input className="input" value={name} maxLength={40} onChange={e => setName(e.target.value)} /></label>
      <button className="btn primary" onClick={async () => { await db.planDays.update(day.id, { name: name.trim() || day.name }); onClose(); }}>Guardar</button>
      <button className="btn" onClick={async () => { await duplicateDay(day); toast('Dia duplicado.'); onClose(); }}><Icon name="copy" size={18} />Duplicar dia</button>
      {confirm
        ? <button className="btn danger" onClick={async () => { await deleteDay(day.id); onClose(); }}>Confirmar: apagar dia (o histórico mantém-se)</button>
        : <button className="btn danger" onClick={() => setConfirm(true)}><Icon name="trash" size={18} />Apagar dia</button>}
    </Sheet>
  );
}

function PlanSheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const [name, setName] = useState(plan.name);
  const [weeks, setWeeks] = useState(plan.weeks);
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet open onClose={onClose} title="Plano">
      <label className="field"><span>Nome</span><input className="input" value={name} maxLength={60} onChange={e => setName(e.target.value)} /></label>
      <Num label="Semanas do mesociclo (a última é deload)" value={weeks} min={1} max={16} onChange={setWeeks} />
      <button className="btn primary" onClick={async () => { await db.plans.update(plan.id, { name: name.trim() || plan.name, weeks: Number.isFinite(weeks) ? weeks : plan.weeks }); onClose(); }}>Guardar</button>
      <button className="btn" onClick={async () => { await db.plans.update(plan.id, { startedAt: Date.now() }); toast('Mesociclo reiniciado: semana 1.'); onClose(); }}>Reiniciar mesociclo (semana 1 a partir de hoje)</button>
      <button className="btn" onClick={async () => { await duplicatePlan(plan); toast('Plano duplicado e ativado.'); onClose(); }}><Icon name="copy" size={18} />Duplicar plano</button>
      {confirm
        ? <button className="btn danger" onClick={async () => { await deletePlan(plan.id); toast('Plano apagado.'); onClose(); }}>Confirmar: apagar plano (o histórico mantém-se)</button>
        : <button className="btn danger" onClick={() => setConfirm(true)}><Icon name="trash" size={18} />Apagar plano</button>}
    </Sheet>
  );
}

function PlansSheet({ open, plans, onClose, onNew }: { open: boolean; plans: Plan[]; onClose: () => void; onNew: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Os teus planos">
      <div className="list">
        {plans.map(p => (
          <button key={p.id} className="list-item" onClick={async () => { await activatePlan(p.id); onClose(); }}>
            <span className="grow">{p.name}</span>{p.active === 1 ? <span className="chip gold">ativo</span> : <span className="muted xs">ativar</span>}
          </button>
        ))}
      </div>
      <div className="col">
        <button className="btn primary block" onClick={() => { onClose(); go('gerador'); }}><Icon name="calc" size={18} />Gerar plano à medida</button>
        <button className="btn block" onClick={onNew}><Icon name="plus" size={18} />Criar do zero</button>
      </div>
    </Sheet>
  );
}

const LETTERS = 'ABCDEFG';
const SPLITS: { label: string; days: string[] }[] = [
  { label: 'Push / Pull / Legs', days: ['Push', 'Pull', 'Legs'] },
  { label: 'Upper / Lower', days: ['Upper A', 'Lower A', 'Upper B', 'Lower B'] },
  { label: 'Full body', days: ['Full body A', 'Full body B', 'Full body C'] },
  { label: 'Torso / Pernas / Braços', days: ['Torso', 'Pernas', 'Braços e ombros'] }
];

export function PlanWizard({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [weeks, setWeeks] = useState(5);
  const [days, setDays] = useState<string[]>(['Treino A', 'Treino B', 'Treino C']);
  const [err, setErr] = useState('');
  const setCount = (n: number) => setDays(d => n > d.length ? [...d, ...Array.from({ length: n - d.length }, (_, i) => `Treino ${LETTERS[d.length + i]}`)] : d.slice(0, n));
  const create = async () => {
    try { await createPlan({ name, weeks, days }); toast('Plano criado. Agora adiciona os exercícios a cada dia.'); onClose(); }
    catch (e) { setErr((e as Error).message); }
  };
  return (
    <Sheet open onClose={onClose} title="Novo plano">
      <label className="field"><span>Nome do plano</span><input className="input" value={name} maxLength={60} placeholder="ex.: Hipertrofia — inverno" onChange={e => setName(e.target.value)} /></label>
      <Num label="Semanas do mesociclo (a última é deload)" value={weeks} min={1} max={16} onChange={setWeeks} />
      <div className="field"><span>Estrutura (só nomes dos dias; os exercícios escolhes tu)</span>
        <div className="chips">{SPLITS.map(s => <button key={s.label} className="btn sm" onClick={() => setDays(s.days)}>{s.label}</button>)}</div>
      </div>
      <Num label="Dias em rotação" value={days.length} min={1} max={7} onChange={v => Number.isFinite(v) && setCount(v)} />
      <div className="col">
        {days.map((d, i) => (
          <label key={i} className="field"><span>Dia {i + 1}</span>
            <input className="input" value={d} maxLength={40} onChange={e => setDays(ds => ds.map((x, k) => (k === i ? e.target.value : x)))} />
          </label>
        ))}
      </div>
      {err && <span role="alert" style={{ color: 'var(--danger)' }}>{err}</span>}
      <button className="btn primary" onClick={create}>Criar plano</button>
    </Sheet>
  );
}
