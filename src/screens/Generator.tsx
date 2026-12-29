import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { toast } from '../components/Toast';
import { db } from '../db/db';
import { createPlanFromTemplate } from '../db/planActions';
import type { Equipment, Exercise, Muscle } from '../db/types';
import { infoFor } from '../domain/exerciseInfo';
import { fmtClock } from '../domain/format';
import {
  chooseSplit, DEFAULT_ANSWERS, generatePlan, SPLIT_LABEL,
  type Answers, type Experience, type Goal, type Limitation, type Priority, type SplitPref
} from '../domain/generator';
import { go } from '../router';

const KEY = 'forja.gen';
const load = (): Answers => {
  try { return { ...DEFAULT_ANSWERS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULT_ANSWERS; }
};

type Opt<T> = { v: T; t: string; d?: string };
const GOALS: Opt<Goal>[] = [
  { v: 'hipertrofia', t: 'Hipertrofia', d: 'Ganhar músculo. 6–10 reps nos compostos, 10–15 nos isolamentos.' },
  { v: 'forca', t: 'Força + hipertrofia', d: 'Primeiro composto do dia com barra e pesado (agachamento, supino, peso morto: 4–6 reps), resto em hipertrofia.' },
  { v: 'manutencao', t: 'Manutenção', d: 'Manter com menos volume: fases com pouco tempo, viagens, cut agressivo.' }
];
const EXPERIENCE: Opt<Experience>[] = [
  { v: 'avancado', t: 'Avançado', d: '3+ anos consistentes. Treinos perto da falha (RIR 1–2), mais volume.' },
  { v: 'intermedio', t: 'Intermédio', d: '1–3 anos. Volume ~20 % abaixo e RIR 3 nos compostos para a técnica ficar sólida.' }
];
const EQUIP_PRESETS: { t: string; v: Equipment[] }[] = [
  { t: 'Ginásio completo', v: ['Barra', 'Halteres', 'Máquina', 'Cabo', 'Peso corporal', 'Smith', 'Outro'] },
  { t: 'Básico: barra, halteres e cabos', v: ['Barra', 'Halteres', 'Cabo', 'Peso corporal'] },
  { t: 'Só halteres e peso corporal', v: ['Halteres', 'Peso corporal'] }
];
const EQUIP: Equipment[] = ['Barra', 'Halteres', 'Máquina', 'Cabo', 'Smith', 'Peso corporal', 'Outro'];
const PRIORITIES: Priority[] = ['Peito', 'Costas', 'Ombros', 'Braços', 'Pernas', 'Glúteos', 'Gémeos', 'Abdominais'];
const LIMITS: Opt<Limitation>[] = [
  { v: 'ombro', t: 'Ombro' }, { v: 'lombar', t: 'Lombar' }, { v: 'joelho', t: 'Joelho' }, { v: 'cotovelo', t: 'Cotovelo' }, { v: 'punho', t: 'Punho' }
];
const SPLITS: Opt<SplitPref>[] = [
  { v: 'auto', t: 'Automática', d: 'A melhor para os dias que tens.' },
  { v: 'fullbody', t: 'Full body', d: 'Corpo todo em cada treino. Ideal para 2–3 dias.' },
  { v: 'upperlower', t: 'Upper / Lower', d: 'Tronco e pernas alternados. Ideal para 4 dias.' },
  { v: 'ppl', t: 'Push / Pull / Legs', d: 'Empurrar, puxar, pernas. Ideal para 3 ou 6 dias.' }
];

const STEPS = ['Objetivo', 'Dias', 'Tempo', 'Experiência', 'Equipamento', 'Prioridades', 'Limitações', 'Divisão', 'Mesociclo'] as const;

/** Questionário → plano à medida, com pré-visualização antes de gravar. */
export function Generator() {
  const [a, setA] = useState<Answers>(load);
  const [step, setStep] = useState(0);
  const [seed, setSeed] = useState(0);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [peek, setPeek] = useState<Exercise | null>(null);
  const library = useLiveQuery(() => db.exercises.toArray(), []);
  const exById = useMemo(() => new Map((library ?? []).map(e => [e.id, e])), [library]);
  const preview = step >= STEPS.length;
  const plan = useMemo(() => (preview && library ? generatePlan(a, library, seed) : null), [preview, a, library, seed]);

  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA(x => ({ ...x, [k]: v }));
  const toggle = <T,>(xs: T[], v: T, max = Infinity) => (xs.includes(v) ? xs.filter(x => x !== v) : xs.length >= max ? xs : [...xs, v]);
  const next = () => { localStorage.setItem(KEY, JSON.stringify(a)); setStep(s => s + 1); };
  const back = () => (step === 0 ? go('plano') : setStep(s => s - 1));
  const canNext = step !== 4 || a.equipment.length > 0;

  const create = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      await createPlanFromTemplate({ ...plan, name: (name ?? plan.name).trim() || plan.name });
      toast('Plano criado e ativado. Ajusta o que quiseres.');
      go('plano', true);
    } catch (e) { toast((e as Error).message); setBusy(false); }
  };

  const choice = <T extends string>(opts: Opt<T>[], value: T, onPick: (v: T) => void) => (
    <div className="col" role="radiogroup">
      {opts.map(o => (
        <button key={o.v} role="radio" aria-checked={value === o.v} className={`card choice${value === o.v ? ' on' : ''}`} onClick={() => onPick(o.v)}>
          <span className="h3">{o.t}</span>{o.d && <span className="text-2 small">{o.d}</span>}
        </button>
      ))}
    </div>
  );
  const pills = <T extends string | number>(vals: T[], value: T, onPick: (v: T) => void, fmt: (v: T) => string = String) => (
    <div className="pills" role="radiogroup">
      {vals.map(v => <button key={String(v)} role="radio" aria-checked={value === v} className={`btn${value === v ? ' primary' : ''}`} onClick={() => onPick(v)}>{fmt(v)}</button>)}
    </div>
  );

  if (preview) {
    if (!plan) return <main className="screen with-tabs" />;
    const total = plan.days.reduce((t, d) => t + d.slots.reduce((u, s) => u + s.sets, 0), 0);
    const vol = Object.entries(plan.volume).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0)) as [Muscle, number][];
    const maxVol = Math.max(...vol.map(v => v[1]), 1);
    return (
      <main className="screen with-tabs">
        <button className="btn link" style={{ alignSelf: 'flex-start' }} onClick={() => setStep(0)}><Icon name="back" size={18} />Alterar respostas</button>
        <div className="col" style={{ gap: 4 }}>
          <span className="eyebrow">O teu plano à medida</span>
          <h1 className="title" style={{ fontSize: 30 }}>Pré-visualização</h1>
        </div>
        <section className="card hero">
          <label className="field"><span>Nome do plano</span>
            <input className="input" value={name ?? plan.name} maxLength={60} onChange={e => setName(e.target.value)} />
          </label>
          <div className="grid3">
            <div className="col" style={{ gap: 0 }}><span className="stat-l">Divisão</span><span className="stat-v" style={{ fontSize: 17, lineHeight: 1.2 }}>{SPLIT_LABEL[plan.split]}</span></div>
            <div className="col" style={{ gap: 0 }}><span className="stat-l">Séries/semana</span><span className="stat-v">{total}</span></div>
            <div className="col" style={{ gap: 0 }}><span className="stat-l">Mesociclo</span><span className="stat-v">{plan.weeks} sem.</span></div>
          </div>
          <span className="muted xs">A semana {plan.weeks} é de deload automático (metade das séries, RIR 3+). A carga sobe sozinha quando bates o topo da gama de reps em todas as séries.</span>
        </section>
        {plan.warnings.length > 0 && <div className="banner">{plan.warnings.map((w, i) => <div key={i}>{w}</div>)}</div>}

        {plan.days.map((d, i) => (
          <section key={i} className="col" aria-label={d.name}>
            <div className="row between">
              <span className="row" style={{ gap: 8 }}><span className="label accent">Dia {i + 1}</span><span className="h2" style={{ fontSize: 21 }}>{d.name}</span></span>
              <span className="muted xs">~{d.minutes} min</span>
            </div>
            <div className="list">
              {d.slots.map((s, k) => {
                const ex = exById.get(s.exerciseId);
                return (
                  <button key={k} className="list-item" onClick={() => ex && setPeek(ex)} aria-label={`Ver ${ex?.name ?? ''}`}>
                    <span className="avatar" aria-hidden="true">{k + 1}</span>
                    <span className="col grow" style={{ gap: 1 }}>
                      <span className="ellipsis">{ex?.name ?? s.exerciseId}</span>
                      <span className="muted xs">{s.sets} × {s.repMin}–{s.repMax} · RIR {s.rirTarget} · {fmtClock(s.restSec)}</span>
                    </span>
                    <Icon name="info" size={18} />
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <section className="card">
          <span className="label">Volume semanal (séries diretas)</span>
          <div className="col" style={{ gap: 6 }}>
            {vol.map(([m, n]) => (
              <div key={m} className="vol-row"><span className="small">{m}</span><span className="track"><span style={{ width: `${(n / maxVol) * 100}%` }} /></span><span className="small">{n}</span></div>
            ))}
          </div>
        </section>

        <div className="grid2">
          <button className="btn" onClick={() => setSeed(s => s + 1)}><Icon name="copy" size={18} />Outra variação</button>
          <button className="btn primary" disabled={busy} onClick={create}>Criar plano</button>
        </div>

        <Sheet open={!!peek} onClose={() => setPeek(null)} title={peek?.name ?? ''}>
          {peek && <ExerciseAnimation exercise={peek} secondary={peek.secondary?.length ? peek.secondary : infoFor(peek.id)?.secondary ?? []} />}
          {peek && infoFor(peek.id) && <><span className="label">Como se faz</span><ol className="steps">{infoFor(peek.id)!.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></>}
        </Sheet>
      </main>
    );
  }

  const auto = SPLIT_LABEL[chooseSplit({ days: a.days, split: 'auto' })];
  return (
    <main className="screen with-tabs">
      <button className="btn link" style={{ alignSelf: 'flex-start' }} onClick={back}><Icon name="back" size={18} />{step === 0 ? 'Plano' : 'Anterior'}</button>
      <div className="col" style={{ gap: 4 }}>
        <span className="eyebrow">Gerador de plano · {step + 1} de {STEPS.length}</span>
        <div className="progress" aria-hidden="true">{STEPS.map((_, i) => <span key={i} className={i < step ? 'done' : i === step ? 'cur' : ''} />)}</div>
      </div>

      {step === 0 && <><h1 className="title q">Qual é o objetivo deste bloco?</h1>{choice(GOALS, a.goal, v => set('goal', v))}
        <span className="muted small">Orientações gerais de treino, não aconselhamento médico. Com lesão ou doença, fala primeiro com um profissional de saúde.</span></>}
      {step === 1 && <><h1 className="title q">Quantos dias por semana vais treinar?</h1>{pills([2, 3, 4, 5, 6], a.days, v => set('days', v))}
        <span className="text-2 small">Sê realista: um plano de 4 dias cumprido rende mais do que um de 6 a meio gás.</span></>}
      {step === 2 && <><h1 className="title q">Quanto tempo tens por treino?</h1>{pills([45, 60, 75, 90], a.minutes, v => set('minutes', v), v => `${v} min`)}
        <span className="text-2 small">Inclui aquecimento. O gerador corta séries de isolamento antes de cortar exercícios.</span></>}
      {step === 3 && <><h1 className="title q">Nível de experiência</h1>{choice(EXPERIENCE, a.experience, v => set('experience', v))}</>}
      {step === 4 && <>
        <h1 className="title q">Que equipamento tens?</h1>
        <div className="col">{EQUIP_PRESETS.map(p => {
          const on = p.v.length === a.equipment.length && p.v.every(x => a.equipment.includes(x));
          return <button key={p.t} role="radio" aria-checked={on} className={`card choice${on ? ' on' : ''}`} onClick={() => set('equipment', p.v)}><span className="h3">{p.t}</span></button>;
        })}</div>
        <span className="label">Ou ajusta</span>
        <div className="chips">{EQUIP.map(e => <button key={e} className={`btn sm${a.equipment.includes(e) ? ' pressed' : ''}`} aria-pressed={a.equipment.includes(e)} onClick={() => set('equipment', toggle(a.equipment, e))}>{e}</button>)}</div>
        {a.equipment.length === 0 && <span role="alert" style={{ color: 'var(--danger)' }}>Escolhe pelo menos um.</span>}
      </>}
      {step === 5 && <>
        <h1 className="title q">Algum grupo muscular a dar prioridade?</h1>
        <span className="text-2 small">Até 2. Recebem ~30 % mais séries e passam para o início do treino.</span>
        <div className="chips">{PRIORITIES.map(p => <button key={p} className={`btn sm${a.priorities.includes(p) ? ' pressed' : ''}`} aria-pressed={a.priorities.includes(p)} onClick={() => set('priorities', toggle(a.priorities, p, 2))}>{p}</button>)}</div>
        <button className={`btn sm${a.priorities.length === 0 ? ' pressed' : ''}`} style={{ alignSelf: 'flex-start' }} onClick={() => set('priorities', [])}>Nenhuma, equilibrado</button>
      </>}
      {step === 6 && <>
        <h1 className="title q">Queres excluir exercícios de alguma zona?</h1>
        <span className="text-2 small">O plano exclui os exercícios que mais carregam a zona escolhida (ex.: joelho → exclui agachamentos e afundos). É um filtro de exercícios, não uma recomendação clínica: se tens uma lesão, segue o que o teu fisioterapeuta ou médico indicar.</span>
        <div className="chips">{LIMITS.map(l => <button key={l.v} className={`btn sm${a.limitations.includes(l.v) ? ' pressed' : ''}`} aria-pressed={a.limitations.includes(l.v)} onClick={() => set('limitations', toggle(a.limitations, l.v))}>{l.t}</button>)}</div>
        <button className={`btn sm${a.limitations.length === 0 ? ' pressed' : ''}`} style={{ alignSelf: 'flex-start' }} onClick={() => set('limitations', [])}>Nenhuma</button>
      </>}
      {step === 7 && <><h1 className="title q">Que divisão preferes?</h1>
        {choice(SPLITS.map(s => s.v === 'auto' ? { ...s, d: `Para ${a.days} dias: ${auto}.` } : s), a.split, v => set('split', v))}</>}
      {step === 8 && <><h1 className="title q">Duração do mesociclo</h1>{pills([4, 5, 6, 8], a.weeks, v => set('weeks', v), v => `${v} sem.`)}
        <span className="text-2 small">A última semana é deload. 5–6 semanas é o habitual para quem já treina há anos.</span></>}

      <button className="btn primary block" disabled={!canNext} onClick={next}>{step === STEPS.length - 1 ? 'Gerar plano' : 'Seguinte'}</button>
    </main>
  );
}
