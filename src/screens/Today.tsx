import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { db } from '../db/db';
import { activePlan, daySlots, nextDay, openSession, planDays, startSession } from '../db/actions';
import type { PlanDay } from '../db/types';
import { fmtDate, fmtDateLong, fmtNum } from '../domain/format';
import { DAY, mesoWeek, volume, weekStart, workSets } from '../domain/stats';
import { go } from '../router';
import { unlockAudio } from '../components/RestTimer';

export function Today() {
  const [pick, setPick] = useState(false);
  const data = useLiveQuery(async () => {
    const [open, plan, next] = await Promise.all([openSession(), activePlan(), nextDay()]);
    const days = plan ? await planDays(plan.id) : [];
    const slots = next ? await daySlots(next.id) : [];
    const exercises = new Map((await db.exercises.toArray()).map(e => [e.id, e]));
    const ws = weekStart(Date.now());
    const weekSets = await db.sets.where('doneAt').aboveOrEqual(ws).toArray();
    const weekSessions = await db.sessions.where('startedAt').aboveOrEqual(ws).filter(s => !!s.endedAt).count();
    const last = await db.sessions.orderBy('startedAt').reverse().filter(s => !!s.endedAt).first();
    const lastSets = last ? await db.sets.where('sessionId').equals(last.id).toArray() : [];
    return { open, plan, next, days, slots, exercises, weekSets, weekSessions, last, lastSets };
  }, []);

  if (!data) return <main className="screen with-tabs" />;
  const { open, plan, next, days, slots, exercises, weekSets, weekSessions, last, lastSets } = data;

  const begin = async (day?: PlanDay) => { unlockAudio(); const id = await startSession(day); go(`treino/${id}`); };

  return (
    <main className="screen with-tabs">
      <div className="row between">
        <div className="col" style={{ gap: 2 }}>
          <span className="eyebrow">{fmtDateLong(Date.now())}</span>
          <h1 className="title">Hoje</h1>
        </div>
        <button className="icon-btn" aria-label="Definições" onClick={() => go('definicoes')}><Icon name="settings" /></button>
      </div>

      {open ? (
        <section className="card" style={{ borderColor: 'var(--accent)' }}>
          <span className="eyebrow">Treino em curso</span>
          <h2 className="h2">{open.name}</h2>
          <span className="text-2">Iniciado às {new Date(open.startedAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}</span>
          <button className="btn primary" onClick={() => { unlockAudio(); go(`treino/${open.id}`); }}>Retomar treino</button>
        </section>
      ) : next ? (
        <section className="card">
          <div className="row between">
            <span className="eyebrow">Próximo treino{plan ? ` · semana ${mesoWeek(plan.startedAt, plan.weeks, Date.now())} de ${plan.weeks}` : ''}</span>
          </div>
          <h2 className="title" style={{ fontSize: 30 }}>{next.name}</h2>
          <div className="col" style={{ gap: 6 }}>
            {slots.map(s => (
              <div key={s.id} className="row between">
                <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{exercises.get(s.exerciseId)?.name ?? '—'}</span>
                <span className="muted">{s.sets} × {s.repMin}–{s.repMax}</span>
              </div>
            ))}
            {slots.length === 0 && <span className="muted">Dia sem exercícios. Adiciona-os no Plano.</span>}
          </div>
          <button className="btn primary" onClick={() => begin(next)}><Icon name="play" size={18} />Começar {next.name}</button>
          <div className="grid2">
            <button className="btn" onClick={() => setPick(true)}>Outro dia</button>
            <button className="btn" onClick={() => begin()}>Treino livre</button>
          </div>
        </section>
      ) : (
        <section className="card">
          <h2 className="h2">Sem plano ativo</h2>
          <span className="text-2">Cria um plano ou começa um treino livre.</span>
          <button className="btn primary" onClick={() => begin()}>Treino livre</button>
          <button className="btn" onClick={() => go('plano')}>Abrir plano</button>
        </section>
      )}

      <section className="col">
        <span className="label">Esta semana</span>
        <div className="grid3">
          <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>Treinos</span><span className="stat-v">{weekSessions}</span></div>
          <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>Séries</span><span className="stat-v">{workSets(weekSets).length}</span></div>
          <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>Volume</span><span className="stat-v">{fmtNum(volume(weekSets) / 1000, 1)} t</span></div>
        </div>
      </section>

      {last && (
        <button className="card" style={{ textAlign: 'left' }} onClick={() => go(`historico/${last.id}`)}>
          <span className="label">Último treino · {fmtDate(last.startedAt)}{Date.now() - last.startedAt < DAY ? ' (hoje)' : ''}</span>
          <div className="row between">
            <span className="h2">{last.name}</span>
            <span className="muted">{workSets(lastSets).length} séries · {fmtNum(volume(lastSets), 0)} kg</span>
          </div>
        </button>
      )}

      <Sheet open={pick} onClose={() => setPick(false)} title="Escolher dia">
        <div className="list">
          {days.map(d => (
            <button key={d.id} className="list-item" onClick={() => { setPick(false); void begin(d); }}>
              <span className="grow">{d.name}</span>{d.id === next?.id && <span className="chip">próximo</span>}<Icon name="next" size={18} />
            </button>
          ))}
        </div>
      </Sheet>
    </main>
  );
}
