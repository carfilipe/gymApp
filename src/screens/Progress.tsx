import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { ExercisePicker } from '../components/ExercisePicker';
import { LineChart } from '../components/LineChart';
import { db } from '../db/db';
import type { Muscle } from '../db/types';
import { fmtDate, fmtNum } from '../domain/format';
import { e1rmSeries, records, sessionsPerWeek, setsPerMuscle, weekStart, weeklyMuscleSets, weeksBefore } from '../domain/stats';
import { go } from '../router';

const fmtKg = (n: number) => fmtNum(n, 2);

export function Progress({ exerciseId }: { exerciseId?: string }) {
  const [pick, setPick] = useState(false);
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const data = useLiveQuery(async () => {
    const exercises = await db.exercises.toArray();
    const since = weeksBefore(Date.now(), 7);
    const [recentSets, sessions] = await Promise.all([
      db.sets.where('doneAt').aboveOrEqual(since).toArray(),
      db.sessions.where('startedAt').aboveOrEqual(since).toArray()
    ]);
    // exercício por defeito: o último feito
    const lastSet = await db.sets.orderBy('doneAt').reverse().filter(s => s.kind === 'work').first();
    const id = exerciseId ?? lastSet?.exerciseId;
    const exSets = id ? await db.sets.where('exerciseId').equals(id).toArray() : [];
    return { exercises, recentSets, sessions, id, exSets };
  }, [exerciseId]);

  if (!data) return <main className="screen with-tabs" />;
  const { exercises, recentSets, sessions, id, exSets } = data;
  const ex = exercises.find(e => e.id === id);
  const series = e1rmSeries(exSets);
  const rec = records(exSets);
  const ws = weekStart(Date.now());
  const thisWeek = setsPerMuscle(recentSets, exercises, ws, weeksBefore(ws, -1));
  const lastWeek = setsPerMuscle(recentSets, exercises, weeksBefore(ws, 1), ws);
  const muscles = [...new Set<Muscle>([...thisWeek.keys(), ...lastWeek.keys()])].sort((a, b) => (thisWeek.get(b) ?? 0) - (thisWeek.get(a) ?? 0));
  const weeks = sessionsPerWeek(sessions, Date.now(), 8);
  const maxW = Math.max(1, ...weeks.map(w => w.count));
  const maxM = Math.max(20, ...muscles.map(m => Math.max(thisWeek.get(m) ?? 0, lastWeek.get(m) ?? 0)));
  const sel = muscle ?? muscles[0] ?? null;
  const selWeeks = sel ? weeklyMuscleSets(recentSets, exercises, sel, Date.now(), 8) : [];
  const maxSel = Math.max(1, ...selWeeks.map(w => w.sets));
  const n1 = (x: number) => fmtNum(x, 1);
  const first = series[0]?.bestE1rm ?? 0, lastV = series[series.length - 1]?.bestE1rm ?? 0;

  return (
    <main className="screen with-tabs">
      <div className="col" style={{ gap: 2 }}>
        <span className="eyebrow">Progressão</span>
        <h1 className="title">Evolução</h1>
      </div>

      <section className="card">
        <button className="row between" style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', minHeight: 44 }} onClick={() => setPick(true)}>
          <div className="col" style={{ gap: 2 }}>
            <span className="label">Exercício</span>
            <span className="h2">{ex?.name ?? 'Escolher exercício'}</span>
          </div>
          <span className="chip">Mudar</span>
        </button>
        {!ex && <span className="text-2 small">Ainda não há treinos registados. Depois do primeiro treino, aqui aparece o 1RM estimado de cada exercício, os recordes e as séries por músculo. Também podes escolher já um exercício para ver o seu histórico.</span>}
        {ex && series.length === 0 && <span className="text-2 small">Ainda sem séries de trabalho em {ex.name}. Regista um treino com este exercício para ver a evolução.</span>}
        {ex && series.length > 0 && (
          <>
            <span className="label">1RM estimado (melhor série por sessão)</span>
            <LineChart data={series.map(p => ({ t: p.t, v: p.bestE1rm, label: `${fmtKg(p.bestSet.kg)} × ${p.bestSet.reps}${p.bestSet.rir != null ? ` @RIR ${p.bestSet.rir}` : ''}` }))} unit="kg" />
            {series.length > 1 && (
              <span className={lastV >= first ? 'accent' : 'text-2'} style={{ fontSize: 13 }}>
                {lastV >= first ? '+' : ''}{fmtNum(((lastV - first) / Math.max(1, first)) * 100, 1)} % desde {fmtDate(series[0].t)} ({series.length} sessões)
              </span>
            )}
            <div className="grid3">
              <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>e1RM máx.</span><span className="stat-v">{fmtNum(rec.bestE1rm, 1)}</span></div>
              <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>Carga máx.</span><span className="stat-v">{fmtKg(rec.heaviest)}</span></div>
              <div className="card tight"><span className="muted" style={{ fontSize: 12 }}>Séries</span><span className="stat-v">{rec.totalSets}</span></div>
            </div>
            {series.length > 0 && (
              <div className="list">
                {[...series].reverse().slice(0, 6).map(p => (
                  <button key={p.sessionId} className="list-item" onClick={() => go(`historico/${p.sessionId}`)}>
                    <span className="muted" style={{ width: 64 }}>{fmtDate(p.t)}</span>
                    <span className="grow">{fmtKg(p.bestSet.kg)} kg × {p.bestSet.reps}</span>
                    <span className="text-2">{fmtNum(p.bestE1rm, 1)}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <section className="card">
        <div className="row between"><span className="label">Séries por músculo · esta semana</span><span className="muted" style={{ fontSize: 12 }}>traço = semana passada</span></div>
        {muscles.length === 0 && <span className="muted">Sem séries nas últimas duas semanas. As séries de trabalho de cada treino contam aqui por músculo.</span>}
        {muscles.map(m => {
          const a = thisWeek.get(m) ?? 0, b = lastWeek.get(m) ?? 0;
          return (
            <button key={m} className="col" aria-pressed={sel === m} aria-label={`${m}: ${n1(a)} séries esta semana, ${n1(b)} na passada`}
              style={{ gap: 4, background: 'none', border: 'none', padding: '6px 0', minHeight: 44, textAlign: 'left', color: 'inherit' }} onClick={() => setMuscle(m)}>
              <div className="row between" style={{ fontSize: 14, width: '100%' }}><span style={sel === m ? { fontWeight: 600 } : undefined}>{m}</span><span className="text-2">{n1(a)} <span className="muted">/ {n1(b)}</span></span></div>
              <div style={{ position: 'relative', height: 8, width: '100%', borderRadius: 4, background: 'var(--surface-2)' }}>
                <div style={{ width: `${Math.min(100, (a / maxM) * 100)}%`, height: '100%', borderRadius: 4, background: 'var(--accent)' }} />
                <div style={{ position: 'absolute', top: -2, bottom: -2, left: `calc(${Math.min(100, (b / maxM) * 100)}% - 1px)`, width: 2, background: 'var(--text-2)' }} />
              </div>
            </button>
          );
        })}
        <span className="muted" style={{ fontSize: 12 }}>Séries de trabalho (sem aquecimentos) em volume fracionado: 1 no músculo principal e 0,5 nos secundários (ex.: supino conta 0,5 para tríceps e ombros). Referência típica para hipertrofia: ~10–20 séries/músculo/semana. Toca num músculo para ver as últimas 8 semanas.</span>
      </section>

      {sel && (
        <section className="card" aria-label="Volume semanal">
          <span className="label">Séries de {sel.toLowerCase()} por semana · últimas 8</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 6, alignItems: 'end', height: 96 }}>
            {selWeeks.map(w => (
              <div key={w.week} className="col" style={{ gap: 4, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }} title={`${n1(w.sets)} séries`}>
                <span style={{ fontSize: 11 }} className="text-2">{w.sets ? n1(w.sets) : ''}</span>
                <div style={{ width: '100%', height: `${(w.sets / maxSel) * 64}px`, minHeight: w.sets ? 4 : 2, borderRadius: '4px 4px 0 0', background: w.sets ? 'var(--accent)' : 'var(--line)' }} />
              </div>
            ))}
          </div>
          <div className="row between muted" style={{ fontSize: 11 }}><span>{fmtDate(selWeeks[0].week)}</span><span>esta semana</span></div>
        </section>
      )}

      <section className="card">
        <span className="label">Treinos por semana · últimas 8</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', gap: 6, alignItems: 'end', height: 96 }}>
          {weeks.map(w => (
            <div key={w.week} className="col" style={{ gap: 4, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }} title={`${w.count} treinos`}>
              <span style={{ fontSize: 11 }} className="text-2">{w.count || ''}</span>
              <div style={{ width: '100%', height: `${(w.count / maxW) * 64}px`, minHeight: w.count ? 4 : 2, borderRadius: '4px 4px 0 0', background: w.count ? 'var(--accent)' : 'var(--line)' }} />
            </div>
          ))}
        </div>
        <div className="row between muted" style={{ fontSize: 11 }}><span>{fmtDate(weeks[0].week)}</span><span>esta semana</span></div>
      </section>

      <ExercisePicker open={pick} onClose={() => setPick(false)} onPick={e => { setPick(false); go(`evolucao/${encodeURIComponent(e.id)}`, true); }} />
    </main>
  );
}
