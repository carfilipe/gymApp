import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ExercisePicker } from '../components/ExercisePicker';
import { Icon } from '../components/Icon';
import { MuscleMap } from '../components/MuscleMap';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { rest, unlockAudio, useRest } from '../components/RestTimer';
import { Sheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { toast } from '../components/Toast';
import { db } from '../db/db';
import { currentBodyweight, daySlots, deleteSet, planWeek, finishSession, logSet, recentSessionSets, restoreSet, updateSet } from '../db/actions';
import type { PlanSlot, SetEntry, SetKind } from '../db/types';
import { infoFor } from '../domain/exerciseInfo';
import { fmtClock, fmtDate, fmtNum } from '../domain/format';
import { platesFor } from '../domain/plates';
import { deloadSets, e1rm, e1rmReliable, isDeloadWeek, isRecord, isRepRecord, suggestNext } from '../domain/progression';
import { alternativesFor } from '../domain/generator';
import { warmupRamp } from '../domain/warmup';
import { exerciseUi, swipeDirection } from '../domain/workout';
import { useKeyboardInset } from '../lib/useKeyboardInset';
import { useNow } from '../lib/useNow';
import { volume, workSets } from '../domain/stats';
import { bodyFactor, effKg, usesBodyweight, withBody } from '../domain/bodyweight';
import { go, seg } from '../router';

const FREE_SLOT: Omit<PlanSlot, 'id' | 'dayId' | 'exerciseId' | 'order'> = { sets: 3, repMin: 8, repMax: 12, rirTarget: 2, restSec: 120 };
const kgTxt = (n: number) => fmtNum(n, 2);

export function Workout({ sessionId }: { sessionId: string }) {
  const sq = useLiveQuery(async () => ({ s: await db.sessions.get(sessionId) }), [sessionId]);
  const session = sq?.s;
  const sets = useLiveQuery(() => db.sets.where('sessionId').equals(sessionId).sortBy('doneAt'), [sessionId]) ?? [];
  const ctx = useLiveQuery(async () => {
    const day = session?.planDayId ? await db.planDays.get(session.planDayId) : undefined;
    const plan = day ? await db.plans.get(day.planId) : undefined;
    const slots = session?.planDayId ? await daySlots(session.planDayId) : [];
    const week = plan ? await planWeek(plan) : 0;
    return { slots, plan, week };
  }, [session?.planDayId]);
  const slots = ctx?.slots ?? [];
  const exercises = useLiveQuery(async () => new Map((await db.exercises.toArray()).map(e => [e.id, e])), []);
  // null = sem registo; undefined = a carregar
  const bodyKg = useLiveQuery(async () => (await currentBodyweight()) ?? null, []);

  const week = ctx?.week ?? 0;
  // O deload fica fixado na sessão ao iniciar; sessões antigas (sem o campo) usam a semana atual.
  const deload = session?.deload != null ? session.deload === 1 : ctx?.plan ? isDeloadWeek(week, ctx.plan.weeks) : false;

  const [idx, setIdx] = useState(0);
  const order = session?.exerciseOrder ?? [];
  const exId = order[Math.min(idx, Math.max(0, order.length - 1))];
  const ex = exId ? exercises?.get(exId) : undefined;
  const bodyEx = !!ex && usesBodyweight(ex.id);
  const baseSlot = slots.find(s => s.exerciseId === exId) ?? { ...FREE_SLOT };
  const slot = deload ? { ...baseSlot, sets: deloadSets(baseSlot.sets), rirTarget: Math.max(baseSlot.rirTarget, 3) } : baseSlot;

  const hist = useLiveQuery(async () => {
    if (!exId) return { exId, last: [] as SetEntry[], previous: [] as SetEntry[], prevBest: 0, prevSets: [] as SetEntry[] };
    const [recent, all] = await Promise.all([recentSessionSets(exId, sessionId, 2), db.sets.where('exerciseId').equals(exId).toArray()]);
    const prevSets = workSets(all.filter(s => s.sessionId !== sessionId));
    // Recordes pela carga efetiva (em peso corporal: lastro + fração do peso corporal guardado na série).
    const prevBest = Math.max(0, ...prevSets.map(withBody).filter(e1rmReliable).map(s => e1rm(s.kg, s.reps, s.rir)));
    return { exId, last: recent[0] ?? [], previous: recent[1] ?? [], prevBest, prevSets };
  }, [exId, sessionId]);
  const histReady = hist !== undefined && hist.exId === exId;
  const last = histReady ? hist.last : [];
  const prevWork = histReady ? hist.previous.filter(s => s.kind === 'work') : [];
  const prevBest = histReady ? hist.prevBest : 0;
  const prevSets = histReady ? hist.prevSets : [];

  const mine = useMemo(() => sets.filter(s => s.exerciseId === exId), [sets, exId]);
  const work = mine.filter(s => s.kind === 'work');
  const lastWork = last.filter(s => s.kind === 'work');
  const suggestion = useMemo(() => (ex && histReady ? suggestNext(lastWork, baseSlot, ex.increment, prevWork) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ex?.id, ex?.increment, histReady, lastWork.map(s => `${s.kg}x${s.reps}@${s.rir}`).join(), prevWork.map(s => `${s.kg}x${s.reps}`).join(), baseSlot.sets, baseSlot.rirTarget, baseSlot.repMin, baseSlot.repMax]);

  // Editor da próxima série
  const [kg, setKg] = useState(0);
  const [reps, setReps] = useState(8);
  const [rir, setRir] = useState<number | null>(2);
  const [kind, setKind] = useState<SetKind>('work');
  const [editing, setEditing] = useState<SetEntry | null>(null);
  const prefilledFor = useRef('');

  // Pré-preenche só quando se muda de exercício (ou após cancelar uma edição). Depois de registar,
  // os valores mantêm-se: assim nunca se sobrepõe ao que o utilizador está a escrever.
  useEffect(() => {
    if (!ex || !histReady || editing) return;
    if (prefilledFor.current === ex.id) return;
    prefilledFor.current = ex.id;
    const prev = work[work.length - 1];
    if (prev) { setKg(prev.kg); setReps(prev.reps); }
    else { setKg(suggestion?.kg ?? lastWork[0]?.kg ?? 0); setReps(suggestion?.reps ?? slot.repMin); }
    // RIR começa vazio: só fica registado se for tocado (antes ficava sempre o alvo, mesmo sem ser verdade).
    setRir(null); setKind('work');
  }, [ex, suggestion, editing, work, lastWork, slot.repMin, slot.rirTarget, histReady]);

  // Treino terminado noutro sítio → ir para o detalhe (efeito, nunca durante o render).
  useEffect(() => { if (session?.endedAt) go(`historico/${seg(session.id)}`, true); }, [session?.endedAt, session?.id]);

  // Ecrã sempre ligado durante o treino (iOS 16.4+ / 18.4+ em modo app).
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const req = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* não suportado */ } };
    const vis = () => document.visibilityState === 'visible' && void req();
    void req(); document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); void lock?.release().catch(() => undefined); };
  }, []);

  const timer = useRest();
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  // Duração do treino: 1 s quando é ela que está no ecrã (sem descanso a correr), parada em segundo plano.
  const now = useNow(1000, !timer.active);
  // Teclado aberto num stepper: a doca sobe para o botão Registar continuar visível (iOS não encolhe o layout).
  const kb = useKeyboardInset(true);

  const [picker, setPicker] = useState<null | 'add' | 'swap'>(null);
  const [finishing, setFinishing] = useState(false);
  const [info, setInfo] = useState(false);
  const [notes, setNotes] = useState('');
  const [prIds, setPrIds] = useState<Set<string>>(new Set());

  if (sq === undefined || !exercises) return <main className="screen" />;
  if (!session) return <main className="screen"><div className="empty">Treino não encontrado.<button className="btn" onClick={() => go('hoje')}>Voltar</button></div></main>;
  if (session.endedAt) return <main className="screen" />;

  const doneCount = (id: string) => sets.filter(s => s.exerciseId === id && s.kind === 'work').length;
  const targetFor = (id: string) => { const n = slots.find(s => s.exerciseId === id)?.sets ?? FREE_SLOT.sets; return deload ? deloadSets(n) : n; };
  const nextId = order[idx + 1];
  const ui = exerciseUi({ workDone: work.length, target: slot.sets, editing: !!editing, kind, hasNext: !!nextId });
  const exerciseDone = ui.done;
  const plates = ex?.equipment === 'Barra' && kg > 20 ? platesFor(kg) : null;
  const exInfo = ex ? infoFor(ex.id) : undefined;
  const warmupDone = (w: { kg: number; reps: number }) => mine.some(s => s.kind === 'warmup' && s.kg === w.kg && s.reps === w.reps);
  const ramp = ex && work.length === 0 && !editing && !deload ? warmupRamp(kg, ex.equipment, ex.increment) : [];
  const logWarmup = async (w: { kg: number; reps: number }) => {
    unlockAudio();
    if (!ex) return;
    await logSet({ sessionId, exerciseId: ex.id, kind: 'warmup', kg: w.kg, reps: w.reps, rir: null });
    rest.start(60);
  };
  const altIds = ex ? alternativesFor(ex.id) : [];
  const swapSuggested = !ex ? [] : (altIds.length
    ? altIds.map(id => exercises.get(id)).filter((e): e is NonNullable<typeof e> => !!e && !e.archived && e.id !== ex.id)
    : [...exercises.values()].filter(e => e.muscle === ex.muscle && e.id !== ex.id && !e.archived).sort((a, b) => a.name.localeCompare(b.name, 'pt'))).slice(0, 8);

  const submit = async () => {
    unlockAudio();
    if (!ex) return;
    if (editing) {
      await updateSet(editing.id, { kg, reps, rir: kind === 'warmup' ? null : rir, kind });
      setEditing(null); prefilledFor.current = '';
      return;
    }
    // Valores improváveis (erro de escrita) contaminam recordes e gráficos: confirmar antes de gravar.
    const topBefore = Math.max(0, ...prevSets.map(s => s.kg), ...work.map(s => s.kg));
    if ((topBefore > 0 && kg > Math.max(topBefore * 1.5, topBefore + 20)) || kg > 500 || reps > 50) {
      if (!confirm(`Confirmas ${kgTxt(kg)} kg × ${reps}? É muito acima do teu histórico.`)) return;
    }
    const sessionBest = Math.max(0, ...work.map(withBody).filter(e1rmReliable).map(s => e1rm(s.kg, s.reps, s.rir)));
    const entry = await logSet({ sessionId, exerciseId: ex.id, kind, kg, reps, rir: kind === 'warmup' ? null : rir });
    if (kind === 'work') {
      const eff = withBody(entry);
      const e1rmPr = prevBest > 0 && isRecord(eff, Math.max(prevBest, sessionBest));
      const repPr = !e1rmPr && isRepRecord(eff, [...prevSets, ...work].map(withBody));
      if (e1rmPr || repPr) {
        setPrIds(p => new Set(p).add(entry.id));
        const bwTxt = entry.bodyKg ? ' (com peso corporal)' : '';
        toast(e1rmPr ? `Novo recorde em ${ex.name}: e1RM ${fmtNum(e1rm(eff.kg, reps, rir), 1)} kg${bwTxt}`
          : `Recorde em ${ex.name}: ${kgTxt(eff.kg)} kg${bwTxt} × ${reps} (nunca tinhas feito tanto com ${reps}+ reps)`);
        navigator.vibrate?.(60);
      }
    }
    rest.start(kind === 'warmup' ? 60 : slot.restSec);
    setRir(null);
    // Volta sempre ao modo de trabalho: evita gravar séries de trabalho como aquecimento por esquecimento.
    if (kind === 'warmup') setKind('work');
  };

  const startEdit = (s: SetEntry) => { setEditing(s); setKg(s.kg); setReps(s.reps); setRir(s.rir); setKind(s.kind); };
  const cancelEdit = () => { setEditing(null); prefilledFor.current = ''; };

  const changeOrder = async (mut: (o: string[]) => string[]) => db.sessions.update(sessionId, { exerciseOrder: mut([...order]) });
  const onPick = async (id: string) => {
    const at = order.indexOf(id);
    // Nunca o mesmo exercício duas vezes na sessão (as séries das duas posições misturavam-se): vai para o que já existe.
    if (at >= 0 && picker === 'swap') { if (mine.length === 0 && at !== idx) { await changeOrder(o => o.filter((_, i) => i !== idx)); setIdx(at > idx ? at - 1 : at); } else setIdx(at); }
    else if (picker === 'swap' && exId && mine.length === 0) await changeOrder(o => o.map((x, i) => (i === idx ? id : x)));
    else if (picker === 'swap') { await changeOrder(o => { o.splice(idx + 1, 0, id); return o; }); setIdx(idx + 1); }
    else {
      const at = order.indexOf(id);
      if (at < 0) { await changeOrder(o => [...o, id]); setIdx(order.length); } else setIdx(at);
    }
    setPicker(null); prefilledFor.current = '';
  };

  const finish = async () => {
    rest.stop();
    const kept = await finishSession(sessionId, notes.trim() || undefined);
    if (!kept) toast('Treino sem séries descartado.');
    go(kept ? `historico/${seg(sessionId)}` : 'hoje', true);
  };

  // durante um descanso, o relógio do descanso (250 ms) também atualiza a duração mostrada no topo
  // Deslizar na horizontal muda de exercício (os botões ‹ › continuam na doca). Só gestos claramente
  // horizontais e longos, para não roubar o scroll vertical; ignora gestos que começam em campos de texto.
  const onSwipeStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    swipe.current = e.touches.length === 1 && !(e.target as HTMLElement).closest('input, textarea') ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
  };
  const onSwipeEnd = (e: React.TouchEvent) => {
    const s0 = swipe.current; swipe.current = null;
    if (!s0 || editing) return;
    const t = e.changedTouches[0];
    const dir = swipeDirection(t.clientX - s0.x, t.clientY - s0.y, Date.now() - s0.t);
    if (dir === 'next' && idx < order.length - 1) setIdx(idx + 1);
    if (dir === 'prev' && idx > 0) setIdx(idx - 1);
  };

  const elapsed = (Math.max(now, timer.now) - session.startedAt) / 1000;
  const allWork = workSets(sets);

  return (
    <>
      <main className="screen" style={{ gap: 14, paddingBottom: 16 }} onTouchStart={onSwipeStart} onTouchEnd={onSwipeEnd}>
        <div className="row between">
          <div className="col" style={{ gap: 2, minWidth: 0 }}>
            <span className="eyebrow ellipsis">{timer.active ? `${timer.remaining > 0 ? 'Descanso' : 'Pronto'} · ${fmtClock(elapsed)}` : session.name}</span>
            <span role="timer" aria-label={timer.active ? 'Descanso' : 'Duração'} style={{ fontSize: 30, fontWeight: 600, letterSpacing: -0.5, color: timer.active ? (timer.remaining > 0 ? 'var(--accent)' : 'var(--good)') : undefined }}>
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
          <section className="card hero">
            <h2 className="h2">Treino livre</h2>
            <span className="text-2 small">Adiciona o primeiro exercício da biblioteca.</span>
            <button className="btn primary" onClick={() => setPicker('add')}><Icon name="plus" size={18} />Adicionar exercício</button>
          </section>
        ) : (
          <>
            <section className="card hero">
              <div className="row between">
                <span className="label">Exercício {idx + 1} de {order.length} · {ex.muscle}</span>
                <button className="btn sm ghost" style={{ minHeight: 32, padding: '0 6px', color: 'var(--accent)' }} onClick={() => setInfo(true)}><Icon name="info" size={18} />Técnica</button>
              </div>
              <h1 className="title" style={{ fontSize: 30 }}>{ex.name}</h1>
              <div className="chips">
                <span className="chip gold">{slot.sets} × {slot.repMin}–{slot.repMax}</span>
                <span className="chip">RIR {slot.rirTarget}</span>
                <span className="chip">Descanso {fmtClock(slot.restSec)}</span>
                {deload && <span className="chip" style={{ color: 'var(--warn)' }}>deload</span>}
              </div>
              {baseSlot.notes && <span className="small row" style={{ gap: 6, alignItems: 'flex-start' }}><Icon name="edit" size={15} /><span>{baseSlot.notes}</span></span>}
              {lastWork.length > 0 && (
                <span className="text-2 small">Última vez ({fmtDate(lastWork[0].doneAt)}): {lastWork.map(s => `${kgTxt(s.kg)}×${s.reps}`).join(' · ')}</span>
              )}
              {suggestion && !deload && <span className="accent small">{suggestion.text}</span>}
              {suggestion?.lighterKg != null && !deload && kg !== suggestion.lighterKg && (
                <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setKg(suggestion.lighterKg!)}>Usar {kgTxt(suggestion.lighterKg)} kg</button>
              )}
              {deload && <span className="small" style={{ color: 'var(--warn)' }}>Deload: mantém a carga, faz {slot.sets} {slot.sets === 1 ? 'série' : 'séries'} longe da falha.</span>}
            </section>

            <div className="sets">
              <div className="set-row head"><span>#</span><span>ANTERIOR</span><span>KG</span><span>REPS</span><span>RIR</span><span /></div>
              {mine.map(s => {
                const wi = work.indexOf(s);
                const prev = wi >= 0 ? lastWork[wi] : undefined;
                const pr = prIds.has(s.id);
                return (
                  <button key={s.id} className={`set-row${s.kind === 'warmup' ? ' warmup' : ''}${editing?.id === s.id ? ' editing' : ''}${pr ? ' pr' : ''}`} onClick={() => startEdit(s)} aria-label={`Editar série ${s.kind === 'warmup' ? 'de aquecimento' : wi + 1}`}>
                    <span className="idx muted">{s.kind === 'warmup' ? 'A' : wi + 1}</span>
                    <span className="muted">{prev ? `${kgTxt(prev.kg)} × ${prev.reps}` : '—'}</span>
                    <b>{kgTxt(s.kg)}</b><b>{s.reps}</b><span>{s.rir ?? '—'}</span>
                    {pr ? <span className="accent" aria-label="Recorde"><Icon name="trophy" size={20} /></span>
                      : <svg width="22" height="22" viewBox="0 0 24 24" role="img" aria-label="Concluída"><circle cx="12" cy="12" r="11" fill={s.kind === 'warmup' ? 'var(--surface-3)' : 'var(--accent)'} /><path d="M7 12.5l3.2 3L17 9" fill="none" stroke={s.kind === 'warmup' ? 'var(--text-2)' : 'var(--accent-ink)'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                  </button>
                );
              })}
              {ui.showNextRow && (
                <div className="set-row active" aria-label="Próxima série">
                  <span className="accent" style={{ fontWeight: 600 }}>{kind === 'warmup' ? 'A' : work.length + 1}</span>
                  <span className="muted">{kind === 'work' && lastWork[work.length] ? `${kgTxt(lastWork[work.length].kg)} × ${lastWork[work.length].reps}` : '—'}</span>
                  <b>{kgTxt(kg)}</b><b>{reps}</b><span>{kind === 'warmup' ? '—' : rir ?? '—'}</span>
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="none" stroke="var(--muted)" strokeWidth="1.5" /></svg>
                </div>
              )}
              {ui.done && !editing && kind === 'work' && (
                <span className="small" style={{ color: 'var(--good)', padding: '4px 2px' }} aria-label="Exercício cumprido">
                  ✓ {Math.min(work.length, slot.sets)} de {slot.sets} {slot.sets === 1 ? 'série feita' : 'séries feitas'}{work.length > slot.sets ? ` (+${work.length - slot.sets} extra)` : ''}
                </span>
              )}
            </div>
            {ramp.length > 0 && (
              <div className="col" style={{ gap: 6 }} aria-label="Aquecimento sugerido">
                <span className="label">Aquecimento sugerido · toca para registar</span>
                <div className="chips">
                  {ramp.map((w, i) => {
                    const done = warmupDone(w);
                    return (
                      <button key={i} className={`btn sm${done ? ' pressed' : ''}`} aria-pressed={done}
                        aria-label={`Aquecimento sugerido ${kgTxt(w.kg)} kg × ${w.reps}`} onClick={() => logWarmup(w)}>{kgTxt(w.kg)} × {w.reps}</button>
                    );
                  })}
                </div>
              </div>
            )}
            {plates && (
              <span className="muted small"><Icon name="calc" size={14} /> Por lado (barra 20 kg): <span className="text-2">{plates.perSide.map(p => kgTxt(p)).join(' + ') || '—'}</span>
                {Math.abs(plates.remainder) > 0.01 && <span style={{ color: 'var(--warn)' }}> · faltam {kgTxt(plates.remainder)} kg</span>}</span>
            )}
            {bodyEx && bodyKg !== undefined && (
              <span className="muted small" aria-label="Peso corporal">{bodyKg
                ? <>Peso corporal {kgTxt(bodyKg)} kg{bodyFactor(ex.id) < 1 ? ` × ${Math.round(bodyFactor(ex.id) * 100)} %` : ''} + lastro = <span className="text-2">{kgTxt(effKg({ exerciseId: ex.id, kg, bodyKg }))} kg efetivos</span> (conta nos recordes e no volume)</>
                : 'Sem peso corporal registado: recordes e volume contam só o lastro.'}</span>
            )}
            {bodyEx && bodyKg === null && <button className="btn link" style={{ alignSelf: 'flex-start' }} onClick={() => go('definicoes')}>Registar peso corporal ›</button>}
            {nextId && <span className="text-2 small"><span className="label">A seguir · </span>{exercises.get(nextId)?.name}</span>}
          </>
        )}
      </main>

      <div className="dock" style={kb ? { transform: `translateY(-${kb}px)` } : undefined}>
        {ex && (
          <>
            <div className="grid2">
              <Stepper label={bodyEx ? 'Lastro em kg' : 'Carga em kg'} value={kg} onChange={setKg} step={ex.increment || 1} unit="kg" />
              <Stepper label="Repetições" value={reps} onChange={v => setReps(Math.round(v))} step={1} unit="reps" decimals={0} />
            </div>
            <div className="seg" role="group" aria-label="Repetições em reserva">
              <button aria-pressed={kind === 'warmup'} style={{ flex: 'none', width: 66, ...(kind === 'warmup' ? { background: 'var(--warn)', borderColor: 'var(--warn)', color: 'var(--accent-ink)' } : {}) }}
                aria-label="Marcar como aquecimento" onClick={() => setKind(kind === 'warmup' ? 'work' : 'warmup')}>Aquec.</button>
              {[0, 1, 2, 3, 4].map(v => (
                <button key={v} aria-label={`RIR ${v === 4 ? '4 ou mais' : v}`} aria-pressed={kind === 'work' && rir === v} disabled={kind === 'warmup'} onClick={() => setRir(v)}>{v === 4 ? '4+' : v}</button>
              ))}
            </div>
            {editing ? (
              <div className="grid3" style={{ gridTemplateColumns: '1fr 1fr 1.4fr' }}>
                <button className="btn" style={{ minHeight: 56 }} onClick={cancelEdit}>Cancelar</button>
                <button className="btn danger" style={{ minHeight: 56 }} onClick={async () => {
                  const gone = editing; await deleteSet(gone.id); cancelEdit();
                  toast('Série apagada.', { label: 'Desfazer', run: () => restoreSet(gone) });
                }} aria-label="Apagar série"><Icon name="trash" size={18} />Apagar</button>
                <button className="btn primary" onClick={submit}>Guardar</button>
              </div>
            ) : ui.extra ? (
              <div className="grid2" style={{ gridTemplateColumns: '1fr 1.4fr' }}>
                <button className="btn" style={{ minHeight: 56 }} onClick={submit}>Série extra</button>
                {nextId
                  ? <button className="btn primary" onClick={() => setIdx(idx + 1)}>Seguinte <Icon name="next" size={18} /></button>
                  : <button className="btn primary" onClick={() => setFinishing(true)}>Terminar treino</button>}
              </div>
            ) : (
              <button className="btn primary" onClick={submit}>{kind === 'warmup' ? 'Registar aquecimento' : `Registar série ${work.length + 1}`}</button>
            )}
          </>
        )}
        <div className="row" style={{ gap: 8 }}>
          <button className="icon-btn" aria-label="Exercício anterior" disabled={idx === 0} onClick={() => setIdx(Math.max(0, idx - 1))}><Icon name="back" size={20} /></button>
          <button className="btn sm grow" onClick={() => setPicker('swap')} disabled={!ex}><Icon name="swap" size={18} />Trocar</button>
          <button className="btn sm grow" onClick={() => setPicker('add')}><Icon name="plus" size={18} />Exercício</button>
          <button className={`icon-btn${exerciseDone && nextId ? ' pressed' : ''}`} aria-label="Exercício seguinte" disabled={idx >= order.length - 1}
            onClick={() => setIdx(Math.min(order.length - 1, idx + 1))}><Icon name="next" size={20} /></button>
        </div>
      </div>

      <ExercisePicker open={picker !== null} onClose={() => setPicker(null)} onPick={e => onPick(e.id)}
        suggested={picker === 'swap' ? swapSuggested : []} suggestedLabel={altIds.length ? 'Do mesmo padrão' : `Mesmo músculo (${ex?.muscle ?? ''})`}
        title={picker === 'swap' ? 'Trocar exercício' : 'Adicionar exercício'} />

      <Sheet open={info && !!ex} onClose={() => setInfo(false)} title={ex?.name ?? ''}>
        {ex && <ExerciseAnimation exercise={ex} secondary={ex.secondary?.length ? ex.secondary : exInfo?.secondary ?? []} />}
        {ex && <MuscleMap primary={ex.muscle} secondary={ex.secondary?.length ? ex.secondary : exInfo?.secondary ?? []} />}
        {exInfo && <><span className="label">Como se faz</span><ol className="steps">{exInfo.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <span className="label">Erros comuns</span><ul className="dots">{exInfo.mistakes.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
        {ex?.notes && <><span className="label">As tuas notas</span><span className="text-2" style={{ whiteSpace: 'pre-wrap' }}>{ex.notes}</span></>}
        {ex && <button className="btn" onClick={() => { setInfo(false); go(`exercicios/${seg(ex.id)}`); }}>Abrir ficha completa (fotos e vídeos)</button>}
      </Sheet>

      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Terminar treino">
        <div className="grid3">
          <div className="card tight"><span className="stat-l">Duração</span><span className="stat-v">{fmtClock(elapsed)}</span></div>
          <div className="card tight"><span className="stat-l">Séries</span><span className="stat-v">{allWork.length}</span></div>
          <div className="card tight"><span className="stat-l">Volume</span><span className="stat-v">{fmtNum(volume(sets) / 1000, 2)} t</span></div>
        </div>
        {prIds.size > 0 && <span className="accent"><Icon name="trophy" size={16} /> {prIds.size} {prIds.size === 1 ? 'recorde' : 'recordes'} neste treino</span>}
        {sets.length === 0 && <span className="banner">Sem séries registadas — o treino será descartado.</span>}
        <label className="field"><span>Notas (opcional)</span>
          <textarea className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Sensações, dores, sono, ajustes para a próxima…" />
        </label>
        <button className="btn primary" onClick={finish}>{sets.length === 0 ? 'Descartar treino' : 'Terminar e guardar'}</button>
        <button className="btn" onClick={() => setFinishing(false)}>Continuar a treinar</button>
      </Sheet>
    </>
  );
}
