import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { unlockAudio } from '../components/RestTimer';
import { db } from '../db/db';
import { activePlan, daySlots, nextDay, openSession, planDays, startSession } from '../db/actions';
import type { PlanDay } from '../db/types';
import { fmtDate, fmtDateLong, fmtNum } from '../domain/format';
import { isDeloadWeek } from '../domain/progression';
import { DAY, mesoWeek, volume, weekStart, workSets } from '../domain/stats';
import { go, seg } from '../router';

/** Semanas consecutivas (até à atual) com pelo menos um treino concluído. */
function streakWeeks(starts: number[], now: number) {
  const weeks = new Set(starts.map(weekStart));
  let w = weekStart(now), n = 0;
  if (!weeks.has(w)) w -= 7 * DAY;
  while (weeks.has(w)) { n++; w -= 7 * DAY; }
  return n;
}

export function Today() {
  const [pick, setPick] = useState(false);
  const data = useLiveQuery(async () => {
    const [open, plan, next] = await Promise.all([openSession(), activePlan(), nextDay()]);
    const days = plan ? await planDays(plan.id) : [];
    const slots = next ? await daySlots(next.id) : [];
    const exercises = new Map((await db.exercises.toArray()).map(e => [e.id, e]));
    const ws = weekStart(Date.now());
    const weekSets = await db.sets.where('doneAt').aboveOrEqual(ws).toArray();
    const done = await db.sessions.where('startedAt').aboveOrEqual(ws - 52 * 7 * DAY).filter(s => !!s.endedAt).toArray();
    const last = await db.sessions.orderBy('startedAt').reverse().filter(s => !!s.endedAt).first();
    const lastSets = last ? await db.sets.where('sessionId').equals(last.id).toArray() : [];
    return { open, plan, next, days, slots, exercises, weekSets, done, last, lastSets };
  }, []);

  if (!data) return <main className="screen with-tabs" />;
  const { open, plan, next, days, slots, exercises, weekSets, done, last, lastSets } = data;
  const ws = weekStart(Date.now());
  const weekCount = done.filter(s => s.startedAt >= ws).length;
  const target = Math.max(1, days.length || 3);
  const streak = streakWeeks(done.map(s => s.startedAt), Date.now());
  const week = plan ? mesoWeek(plan.startedAt, plan.weeks, Date.now()) : 0;
  const deload = plan ? isDeloadWeek(week, plan.weeks) : false;
  const lastBackup = Number(localStorage.getItem('forja.lastBackup') ?? 0);
  const needBackup = done.length >= 3 && Date.now() - lastBackup > 14 * DAY;

  const begin = async (day?: PlanDay) => { unlockAudio(); const id = await startSession(day); go(`treino/${seg(id)}`); };

  return (
    <main className="screen with-tabs">
      <div className="row between">
        <div className="col" style={{ gap: 2 }}>
          <span className="eyebrow">{fmtDateLong(Date.now())}</span>
          <h1 className="title">Hoje</h1>
        </div>
        <button className="icon-btn" aria-label="Definições" onClick={() => go('definicoes')}><Icon name="settings" /></button>
      </div>

      <section className="card" style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Ring value={weekCount / target} label={`${weekCount} de ${target} treinos esta semana`}>
          <span style={{ fontSize: 20, fontWeight: 600 }}>{weekCount}</span><span className="muted xs">de {target}</span>
        </Ring>
        <div className="col grow" style={{ gap: 2 }}>
          <span className="label">Esta semana</span>
          <span className="text-2 small">{workSets(weekSets).length} séries · {fmtNum(volume(weekSets) / 1000, 1)} t de volume</span>
          <span className="small">{streak > 0 ? <><span className="accent">{streak} {streak === 1 ? 'semana' : 'semanas'}</span> seguidas a treinar</> : <span className="muted">Começa a tua série de semanas.</span>}</span>
        </div>
      </section>

      {needBackup && <button className="banner" style={{ textAlign: 'left' }} onClick={() => go('definicoes')}>Faz um backup dos teus treinos (último há mais de 14 dias) ›</button>}

      {open ? (
        <section className="card hero">
          <span className="eyebrow">Treino em curso</span>
          <h2 className="title" style={{ fontSize: 32 }}>{open.name}</h2>
          <span className="text-2 small">Iniciado às {new Date(open.startedAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}</span>
          <button className="btn primary" onClick={() => { unlockAudio(); go(`treino/${seg(open.id)}`); }}><Icon name="play" size={18} />Retomar treino</button>
        </section>
      ) : next ? (
        <section className="card hero">
          <span className="eyebrow">Próximo treino{plan ? ` · semana ${week} de ${plan.weeks}` : ''}</span>
          <h2 className="title" style={{ fontSize: 34 }}>{next.name}</h2>
          {deload && <span className="banner">Semana de deload: metade das séries, mesma carga, RIR 3–4. Recupera para o próximo bloco.</span>}
          <hr className="rule" />
          <div className="col" style={{ gap: 7 }}>
            {slots.map(s => (
              <div key={s.id} className="row between small">
                <span className="grow ellipsis">{exercises.get(s.exerciseId)?.name ?? '—'}</span>
                <span className="muted">{s.sets} × {s.repMin}–{s.repMax}</span>
              </div>
            ))}
            {slots.length === 0 && <span className="muted small">Dia sem exercícios — adiciona-os no Plano.</span>}
          </div>
          <button className="btn primary" disabled={slots.length === 0} onClick={() => begin(next)}><Icon name="play" size={18} />Começar {next.name}</button>
          <div className="grid2">
            <button className="btn" onClick={() => setPick(true)}>Outro dia</button>
            <button className="btn" onClick={() => begin()}>Treino livre</button>
          </div>
        </section>
      ) : (
        <section className="card hero">
          <span className="eyebrow">Bem-vindo</span>
          <h2 className="h2">Ainda não tens um plano</h2>
          <span className="text-2 small">Cria o teu plano com os exercícios da biblioteca, ou faz já um treino livre.</span>
          <button className="btn primary" onClick={() => go('plano')}><Icon name="plus" size={18} />Criar o meu plano</button>
          <button className="btn" onClick={() => begin()}>Treino livre</button>
        </section>
      )}

      {last && (
        <button className="card" onClick={() => go(`historico/${seg(last.id)}`)}>
          <span className="label">Último treino · {fmtDate(last.startedAt)}</span>
          <div className="row between">
            <span className="h2" style={{ fontSize: 22 }}>{last.name}</span>
            <span className="muted small">{workSets(lastSets).length} séries · {fmtNum(volume(lastSets), 0)} kg</span>
          </div>
        </button>
      )}

      <Sheet open={pick} onClose={() => setPick(false)} title="Escolher dia">
        <div className="list">
          {days.map(d => (
            <button key={d.id} className="list-item" onClick={() => { setPick(false); void begin(d); }}>
              <span className="grow">{d.name}</span>{d.id === next?.id && <span className="chip gold">próximo</span>}<Icon name="next" size={18} />
            </button>
          ))}
        </div>
      </Sheet>
    </main>
  );
}
