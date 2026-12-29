import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Icon } from '../components/Icon';
import { db } from '../db/db';
import { deleteSession } from '../db/actions';
import { fmtClock, fmtDate, fmtDateLong, fmtNum } from '../domain/format';
import { e1rm } from '../domain/progression';
import { volume, workSets } from '../domain/stats';
import { go, seg } from '../router';

/** Calendário do mês; os dias com treino abrem esse treino (o primeiro do dia, se houver vários). */
function MonthCalendar({ days }: { days: Map<string, string> }) {
  const [offset, setOffset] = useState(0);
  const base = new Date(); base.setDate(1); base.setHours(0, 0, 0, 0); base.setMonth(base.getMonth() + offset);
  const first = (base.getDay() + 6) % 7;
  const n = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const today = key(new Date());
  const cells = Array.from({ length: Math.ceil((first + n) / 7) * 7 }, (_, i) => new Date(base.getFullYear(), base.getMonth(), i - first + 1));
  const count = cells.filter(d => d.getMonth() === base.getMonth() && days.has(key(d))).length;
  return (
    <section className="card">
      <div className="row between">
        <button className="icon-btn" style={{ border: 'none' }} aria-label="Mês anterior" onClick={() => setOffset(offset - 1)}><Icon name="back" size={18} /></button>
        <div className="col" style={{ alignItems: 'center', gap: 0 }}>
          <span className="h3" style={{ textTransform: 'capitalize' }}>{base.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}</span>
          <span className="muted xs">{count} {count === 1 ? 'treino' : 'treinos'}</span>
        </div>
        <button className="icon-btn" style={{ border: 'none' }} aria-label="Mês seguinte" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}><Icon name="next" size={18} /></button>
      </div>
      <div className="cal" aria-hidden="true">{['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => <span key={i} style={{ background: 'none', aspectRatio: 'auto' }}>{d}</span>)}</div>
      <div className="cal">
        {cells.map((d, i) => {
          const cls = `${days.has(key(d)) ? 'on' : ''}${d.getMonth() !== base.getMonth() ? ' out' : ''}${key(d) === today ? ' today' : ''}`;
          const sid = days.get(key(d));
          return sid
            ? <button key={i} className={cls} aria-label={`Abrir treino de ${d.toLocaleDateString('pt-PT')}`} onClick={() => go(`historico/${seg(sid)}`)}>{d.getDate()}</button>
            : <span key={i} className={cls}>{d.getDate()}</span>;
        })}
      </div>
    </section>
  );
}

export function History() {
  const [limit, setLimit] = useState(30);
  const trained = useLiveQuery(async () => {
    const ss = (await db.sessions.filter(s => !!s.endedAt).toArray()).sort((a, b) => b.startedAt - a.startedAt);
    // dia → treino (o mais cedo do dia fica, por ser o último a ser escrito)
    return new Map(ss.map(s => { const d = new Date(s.startedAt); return [`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`, s.id] as const; }));
  }, []);
  const data = useLiveQuery(async () => {
    const sessions = await db.sessions.orderBy('startedAt').reverse().filter(s => !!s.endedAt).limit(limit).toArray();
    const sets = await db.sets.where('sessionId').anyOf(sessions.map(s => s.id)).toArray();
    return { sessions, sets };
  }, [limit]);
  if (!data) return <main className="screen with-tabs" />;
  const { sessions, sets } = data;
  return (
    <main className="screen with-tabs">
      <div className="col" style={{ gap: 2 }}><span className="eyebrow">Registo</span><h1 className="title">Histórico</h1></div>
      <MonthCalendar days={trained ?? new Map()} />
      {sessions.length === 0 ? <div className="empty">Ainda não há treinos concluídos.</div> : (
      <div className="list">
        {sessions.map(s => {
          const ss = sets.filter(x => x.sessionId === s.id);
          return (
            <button key={s.id} className="list-item" onClick={() => go(`historico/${seg(s.id)}`)}>
              <div className="col grow" style={{ gap: 2 }}>
                <span>{s.name}</span>
                <span className="muted" style={{ fontSize: 13 }}>{fmtDate(s.startedAt)} · {fmtClock(((s.endedAt ?? s.startedAt) - s.startedAt) / 1000)} · {workSets(ss).length} séries · {fmtNum(volume(ss), 0)} kg</span>
              </div>
              <Icon name="next" size={18} />
            </button>
          );
        })}
      </div>)}
      {sessions.length === limit && <button className="btn" onClick={() => setLimit(limit + 30)}>Ver mais</button>}
    </main>
  );
}

export function SessionDetail({ id }: { id: string }) {
  const [confirm, setConfirm] = useState(false);
  const data = useLiveQuery(async () => {
    const session = await db.sessions.get(id);
    const sets = await db.sets.where('sessionId').equals(id).sortBy('doneAt');
    const ex = new Map((await db.exercises.toArray()).map(e => [e.id, e]));
    return { session, sets, ex };
  }, [id]);
  if (!data) return <main className="screen with-tabs" />;
  const { session, sets, ex } = data;
  if (!session) return <main className="screen with-tabs"><div className="empty">Treino não encontrado.</div><button className="btn" onClick={() => go('historico')}>Voltar</button></main>;

  const groups = [...new Set(sets.map(s => s.exerciseId))].map(eid => ({ eid, sets: sets.filter(s => s.exerciseId === eid) }));
  return (
    <main className="screen with-tabs">
      <button className="btn link" style={{ alignSelf: 'flex-start' }} onClick={() => go('historico')}><Icon name="back" size={18} />Histórico</button>
      <div className="col" style={{ gap: 2 }}>
        <span className="eyebrow">{fmtDateLong(session.startedAt)}</span>
        <h1 className="title">{session.name}</h1>
      </div>
      <div className="grid3">
        <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>Duração</span><span className="stat-v">{session.endedAt ? fmtClock((session.endedAt - session.startedAt) / 1000) : 'em curso'}</span></div>
        <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>Séries</span><span className="stat-v">{workSets(sets).length}</span></div>
        <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>Volume</span><span className="stat-v">{fmtNum(volume(sets) / 1000, 2)} t</span></div>
      </div>
      {session.notes && <div className="card"><span className="label">Notas</span><span className="text-2" style={{ whiteSpace: 'pre-wrap' }}>{session.notes}</span></div>}
      {groups.map(g => (
        <section key={g.eid} className="card">
          <button className="row between" style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left' }} onClick={() => go(`evolucao/${seg(g.eid)}`)}>
            <span className="h2" style={{ fontSize: 20 }}>{ex.get(g.eid)?.name ?? '—'}</span><Icon name="progress" size={18} />
          </button>
          {g.sets.map((s, i) => (
            <div key={s.id} className="row between" style={{ fontSize: 15 }}>
              <span className={s.kind === 'warmup' ? '' : 'muted'} style={s.kind === 'warmup' ? { color: 'var(--warn)' } : undefined}>{s.kind === 'warmup' ? 'Aquec.' : `Série ${g.sets.filter((x, j) => j < i && x.kind === 'work').length + 1}`}</span>
              <span className="grow" style={{ textAlign: 'right' }}><b>{fmtNum(s.kg, 2)} kg × {s.reps}</b>{s.rir != null && <span className="muted"> · RIR {s.rir}</span>}</span>
              <span className="muted" style={{ width: 64, textAlign: 'right', fontSize: 13 }}>{s.kind === 'work' ? fmtNum(e1rm(s.kg, s.reps, s.rir), 1) : ''}</span>
            </div>
          ))}
        </section>
      ))}
      {!session.endedAt && <button className="btn primary" onClick={() => go(`treino/${seg(session.id)}`)}>Retomar treino</button>}
      {confirm ? (
        <button className="btn danger" onClick={async () => { await deleteSession(id); go('historico', true); }}>Confirmar: apagar treino definitivamente</button>
      ) : <button className="btn danger" onClick={() => setConfirm(true)}><Icon name="trash" size={18} />Apagar treino</button>}
    </main>
  );
}
