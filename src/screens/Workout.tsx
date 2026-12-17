import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ExercisePicker } from '../components/ExercisePicker';
import { Icon } from '../components/Icon';
import { rest, unlockAudio, useRest } from '../components/RestTimer';
import { Sheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { db } from '../db/db';
import { daySlots, deleteSet, finishSession, lastSetsFor, logSet, updateSet } from '../db/actions';
import type { PlanSlot, SetEntry, SetKind } from '../db/types';
import { fmtClock, fmtDate, fmtNum } from '../domain/format';
import { suggestNext } from '../domain/progression';
import { go } from '../router';

const FREE_SLOT: Omit<PlanSlot, 'id' | 'dayId' | 'exerciseId' | 'order'> = { sets: 3, repMin: 8, repMax: 12, rirTarget: 2, restSec: 120 };
const kgTxt = (n: number) => fmtNum(n, 2);

export function Workout({ sessionId }: { sessionId: string }) {
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId]);
  const sets = useLiveQuery(() => db.sets.where('sessionId').equals(sessionId).sortBy('doneAt'), [sessionId]) ?? [];
  const slots = useLiveQuery(async () => (session?.planDayId ? daySlots(session.planDayId) : []), [session?.planDayId]) ?? [];
  const exercises = useLiveQuery(async () => new Map((await db.exercises.toArray()).map(e => [e.id, e])), []);

  const [idx, setIdx] = useState(0);
  const order = session?.exerciseOrder ?? [];
  const exId = order[Math.min(idx, Math.max(0, order.length - 1))];
  const ex = exId ? exercises?.get(exId) : undefined;
  const slot = slots.find(s => s.exerciseId === exId) ?? { ...FREE_SLOT };
  const lastQ = useLiveQuery(async () => ({ exId, sets: exId ? await lastSetsFor(exId, sessionId) : [] as SetEntry[] }), [exId, sessionId]);
  const lastReady = lastQ !== undefined && lastQ.exId === exId;
  const last = lastReady ? lastQ.sets : [];
  const mine = useMemo(() => sets.filter(s => s.exerciseId === exId), [sets, exId]);
  const work = mine.filter(s => s.kind === 'work');
  const lastWork = last.filter(s => s.kind === 'work');
  const suggestion = useMemo(() => (ex ? suggestNext(lastWork, slot, ex.increment) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ex?.id, ex?.increment, lastWork.length, lastWork.map(s => `${s.kg}x${s.reps}`).join(), slot.sets, slot.repMin, slot.repMax]);

  // Editor da próxima série
  const [kg, setKg] = useState(0);
  const [reps, setReps] = useState(8);
  const [rir, setRir] = useState<number | null>(2);
  const [kind, setKind] = useState<SetKind>('work');
  const [editing, setEditing] = useState<SetEntry | null>(null);
  const prefilledFor = useRef('');

  useEffect(() => {
    if (!ex || !lastReady) return;
    const key = `${ex.id}:${mine.length}`;
    if (prefilledFor.current === key || editing) return;
    prefilledFor.current = key;
    const prev = [...work].pop();
    if (prev) { setKg(prev.kg); setReps(prev.reps); }
    else { setKg(suggestion?.kg ?? lastWork[0]?.kg ?? 0); setReps(suggestion?.reps ?? slot.repMin); }
    setRir(slot.rirTarget); setKind('work');
  }, [ex, mine.length, suggestion, editing, work, lastWork, slot.repMin, slot.rirTarget, lastReady]);

  // Ecrã sempre ligado durante o treino (iOS 16.4+ / 18.4+ em modo app).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const req = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* não suportado */ } };
    const vis = () => document.visibilityState === 'visible' && void req();
    void req(); document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); void lock?.release().catch(() => undefined); };
  }, []);

  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const timer = useRest();

  const [picker, setPicker] = useState<null | 'add' | 'swap'>(null);
  const [finishing, setFinishing] = useState(false);
  const [notes, setNotes] = useState('');

  if (session === undefined || !exercises) return <main className="screen" />;
  if (session === null || !session) return <main className="screen"><p>Treino não encontrado.</p><button className="btn" onClick={() => go('hoje')}>Voltar</button></main>;
  if (session.endedAt) { go(`historico/${session.id}`, true); return null; }

  const doneCount = (id: string) => sets.filter(s => s.exerciseId === id && s.kind === 'work').length;
  const targetFor = (id: string) => slots.find(s => s.exerciseId === id)?.sets ?? FREE_SLOT.sets;
  const exerciseDone = work.length >= slot.sets;
  const nextId = order[idx + 1];

  const submit = async () => {
    unlockAudio();
    if (!ex) return;
    if (editing) {
      await updateSet(editing.id, { kg, reps, rir, kind });
      setEditing(null); prefilledFor.current = '';
      return;
    }
    await logSet({ sessionId, exerciseId: ex.id, kind, kg, reps, rir: kind === 'warmup' ? null : rir });
    rest.start(kind === 'warmup' ? 60 : slot.restSec);
  };

  const startEdit = (s: SetEntry) => { setEditing(s); setKg(s.kg); setReps(s.reps); setRir(s.rir); setKind(s.kind); };
  const cancelEdit = () => { setEditing(null); prefilledFor.current = ''; };

  const changeOrder = async (mut: (o: string[]) => string[]) => db.sessions.update(sessionId, { exerciseOrder: mut([...order]) });
  const onPick = async (id: string) => {
    if (picker === 'swap' && exId && doneCount(exId) === 0 && !mine.length) await changeOrder(o => o.map(x => (x === exId ? id : x)));
    else if (picker === 'swap') { await changeOrder(o => { o.splice(idx + 1, 0, id); return o; }); setIdx(idx + 1); }
    else { if (!order.includes(id)) await changeOrder(o => [...o, id]); setIdx(order.includes(id) ? order.indexOf(id) : order.length); }
    setPicker(null); prefilledFor.current = '';
  };

  const finish = async () => {
    rest.stop();
    const kept = await finishSession(sessionId, notes.trim() || undefined);
    go(kept ? `historico/${sessionId}` : 'hoje', true);
  };

  const elapsed = (now - session.startedAt) / 1000;

  return (
    <>
    <main className="screen" style={{ gap: 14, paddingBottom: 16 }}>
      <div className="row between">
        <div className="col" style={{ gap: 2 }}>
          <span className="eyebrow">{timer.active ? `${timer.remaining > 0 ? 'Descanso' : 'Pronto'} · ${session.name} ${fmtClock(elapsed)}` : session.name}</span>
          <span role="timer" style={{ fontSize: 28, fontWeight: 600, letterSpacing: -0.5, color: timer.active ? (timer.remaining > 0 ? 'var(--accent)' : 'var(--good)') : undefined }}>
            {timer.active ? (timer.remaining > 0 ? fmtClock(timer.remaining) : `+${fmtClock(-timer.remaining)}`) : fmtClock(elapsed)}
          </span>
        </div>
        <div className="row">
          <button className="icon-btn" aria-label="Sair (o treino fica guardado)" onClick={() => go('hoje')}><Icon name="back" size={20} /></button>
          <button className="btn pill" onClick={() => setFinishing(true)}>Terminar</button>
        </div>
      </div>

      {timer.active && (
        <div className="row" style={{ gap: 8 }}>
          <div className="track grow"><span style={{ width: `${Math.min(100, Math.max(0, 100 * (1 - timer.remaining / Math.max(1, timer.total))))}%` }} /></div>
          <button className="btn sm" onClick={() => rest.add(30)}>+30s</button>
          <button className="btn sm" onClick={() => rest.stop()}>Saltar</button>
        </div>
      )}

      {order.length > 0 && (
        <div className="progress" aria-label={`Exercício ${idx + 1} de ${order.length}`}>
          {order.map((id, i) => <span key={id + i} className={i === idx ? 'cur' : doneCount(id) >= targetFor(id) ? 'done' : ''} />)}
        </div>
      )}

      {!ex ? (
        <section className="card">
          <h2 className="h2">Treino livre</h2>
          <span className="text-2">Adiciona o primeiro exercício.</span>
          <button className="btn primary" onClick={() => setPicker('add')}>+ Adicionar exercício</button>
        </section>
      ) : (
        <>
          <section className="card">
            <span className="label">Exercício {idx + 1} de {order.length} · {ex.muscle}</span>
            <h1 className="title" style={{ fontSize: 30 }}>{ex.name}</h1>
            <div className="chips">
              <span className="chip">{slot.sets} × {slot.repMin}–{slot.repMax}</span>
              <span className="chip">RIR {slot.rirTarget}</span>
              <span className="chip">Descanso {fmtClock(slot.restSec)}</span>
            </div>
            {lastWork.length > 0 && (
              <span className="text-2" style={{ fontSize: 13 }}>
                Última vez ({fmtDate(lastWork[0].doneAt)}): {lastWork.map(s => `${kgTxt(s.kg)}×${s.reps}`).join(' · ')}
              </span>
            )}
            {suggestion && <span className="accent" style={{ fontSize: 13 }}>{suggestion.text}</span>}
          </section>

          <div className="sets">
            <div className="set-row head"><span>#</span><span>ANTERIOR</span><span>KG</span><span>REPS</span><span>RIR</span><span /></div>
            {mine.map(s => {
              const prev = lastWork[work.indexOf(s)];
              return (
                <button key={s.id} className={`set-row${s.kind === 'warmup' ? ' warmup' : ''}${editing?.id === s.id ? ' editing' : ''}`} onClick={() => startEdit(s)} aria-label={`Editar série ${s.setIndex + 1}`}>
                  <span className="idx muted">{s.kind === 'warmup' ? 'A' : work.indexOf(s) + 1}</span>
                  <span className="muted">{prev ? `${kgTxt(prev.kg)} × ${prev.reps}` : '—'}</span>
                  <b>{kgTxt(s.kg)}</b><b>{s.reps}</b><span>{s.rir ?? '—'}</span>
                  <svg width="22" height="22" viewBox="0 0 24 24" role="img" aria-label="Concluída"><circle cx="12" cy="12" r="11" fill={s.kind === 'warmup' ? 'var(--line)' : 'var(--accent)'} /><path d="M7 12.5l3.2 3L17 9" fill="none" stroke="var(--accent-ink)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              );
            })}
            {!editing && (
              <div className="set-row active">
                <span className="accent" style={{ fontWeight: 600 }}>{kind === 'warmup' ? 'A' : work.length + 1}</span>
                <span className="muted">{lastWork[work.length] ? `${kgTxt(lastWork[work.length].kg)} × ${lastWork[work.length].reps}` : '—'}</span>
                <b>{kgTxt(kg)}</b><b>{reps}</b><span>{kind === 'warmup' ? '—' : rir ?? '—'}</span>
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="none" stroke="var(--muted)" strokeWidth="1.5" /></svg>
              </div>
            )}
          </div>

          {nextId && <span className="text-2" style={{ fontSize: 14 }}><span className="label">A seguir · </span>{exercises.get(nextId)?.name}</span>}
        </>
      )}
      </main>

      <div className="dock">
      {ex && (
        <>
          <div className="grid2">
            <Stepper label="Carga em kg" value={kg} onChange={setKg} step={ex.increment || 1} unit="kg" />
            <Stepper label="Repetições" value={reps} onChange={v => setReps(Math.round(v))} step={1} unit="reps" decimals={0} />
          </div>

          <div className="seg" role="group" aria-label="Repetições em reserva">
            <button aria-pressed={kind === 'warmup'} style={{ flex: 'none', width: 64, ...(kind === 'warmup' ? { background: 'var(--warn)', borderColor: 'var(--warn)', color: 'var(--accent-ink)' } : {}) }}
              aria-label="Marcar como aquecimento" onClick={() => setKind(kind === 'warmup' ? 'work' : 'warmup')}>Aquec.</button>
            {[0, 1, 2, 3, 4].map(v => (
              <button key={v} aria-pressed={kind === 'work' && rir === v} disabled={kind === 'warmup'} onClick={() => setRir(v)}>{v === 4 ? '4+' : v}</button>
            ))}
          </div>


          {editing ? (
            <div className="col">
              <button className="btn primary" onClick={submit}>Guardar alteração</button>
              <div className="grid2">
                <button className="btn" onClick={cancelEdit}>Cancelar</button>
                <button className="btn danger" onClick={async () => { await deleteSet(editing.id); cancelEdit(); }}><Icon name="trash" size={18} />Apagar série</button>
              </div>
            </div>
          ) : exerciseDone && nextId && kind === 'work' ? (
            <div className="grid2" style={{ gridTemplateColumns: '1fr 1.4fr' }}>
              <button className="btn" style={{ minHeight: 56 }} onClick={submit}>Série extra</button>
              <button className="btn primary" onClick={() => setIdx(idx + 1)}>Seguinte <Icon name="next" size={18} /></button>
            </div>
          ) : (
            <button className="btn primary" onClick={submit}>
              {kind === 'warmup' ? 'Registar aquecimento' : `Registar série ${work.length + 1}`}
            </button>
          )}
        </>
      )}


        <div className="row">
          <button className="icon-btn" aria-label="Exercício anterior" disabled={idx === 0} onClick={() => setIdx(Math.max(0, idx - 1))}><Icon name="back" size={20} /></button>
          <button className="btn sm grow" onClick={() => setPicker('swap')} disabled={!ex}><Icon name="swap" size={18} />Trocar</button>
          <button className="btn sm grow" onClick={() => setPicker('add')}><Icon name="plus" size={18} />Exercício</button>
          <button className="icon-btn" aria-label="Exercício seguinte" disabled={idx >= order.length - 1}
            style={exerciseDone && nextId ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
            onClick={() => setIdx(Math.min(order.length - 1, idx + 1))}><Icon name="next" size={20} /></button>
        </div>
      </div>

      <ExercisePicker open={picker !== null} onClose={() => setPicker(null)} onPick={e => onPick(e.id)}
        title={picker === 'swap' ? 'Trocar exercício' : 'Adicionar exercício'} />

      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Terminar treino">
        <span className="text-2">{sets.filter(s => s.kind === 'work').length} séries de trabalho registadas em {fmtClock(elapsed)}.
          {sets.length === 0 && ' Sem séries — o treino será descartado.'}</span>
        <label className="field"><span>Notas (opcional)</span>
          <textarea className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Sensações, dores, sono, ajustes para a próxima…" />
        </label>
        <button className="btn primary" onClick={finish}>Terminar e guardar</button>
        <button className="btn" onClick={() => setFinishing(false)}>Continuar a treinar</button>
      </Sheet>
    </>
  );
}
