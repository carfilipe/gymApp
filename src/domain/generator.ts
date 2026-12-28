import type { Equipment, Muscle } from '../db/types';
import { EXERCISE_INFO } from './exerciseInfo';
import { EXTRA_INFO } from './libraryExtra';

/**
 * Gerador de planos à medida. Lógica pura: recebe as respostas ao questionário e a
 * biblioteca, devolve um plano (dias → exercícios com séries/reps/RIR/descanso).
 *
 * Princípios (hipertrofia/força para quem já treina):
 *  - volume semanal por músculo em séries diretas (alvo × objetivo × experiência × prioridade);
 *  - frequência 2×/semana por músculo sempre que os dias o permitem;
 *  - compostos primeiro, isolamentos depois; prioridades sobem na ordem do dia;
 *  - o tempo de sessão manda: corta séries de isolamentos não prioritários antes de cortar exercícios;
 *  - limitações físicas excluem os exercícios que mais carregam a zona indicada.
 */

export type Goal = 'hipertrofia' | 'forca' | 'manutencao';
export type Experience = 'intermedio' | 'avancado';
export type SplitPref = 'auto' | 'fullbody' | 'upperlower' | 'ppl';
export type Limitation = 'ombro' | 'lombar' | 'joelho' | 'cotovelo' | 'punho';
export type Priority = 'Peito' | 'Costas' | 'Ombros' | 'Braços' | 'Pernas' | 'Glúteos' | 'Gémeos' | 'Abdominais';

export interface Answers {
  goal: Goal;
  days: number;            // 2–6
  minutes: number;         // 45 | 60 | 75 | 90
  experience: Experience;
  equipment: Equipment[];
  priorities: Priority[];  // até 2
  limitations: Limitation[];
  split: SplitPref;
  weeks: number;           // 4–8 (a última é deload)
}

export const DEFAULT_ANSWERS: Answers = {
  goal: 'hipertrofia', days: 4, minutes: 60, experience: 'avancado',
  equipment: ['Barra', 'Halteres', 'Máquina', 'Cabo', 'Peso corporal', 'Smith', 'Outro'],
  priorities: [], limitations: [], split: 'auto', weeks: 5
};

export interface LibEx { id: string; name: string; muscle: Muscle; equipment: Equipment; archived?: 0 | 1 }

export interface GenSlot { exerciseId: string; sets: number; repMin: number; repMax: number; rirTarget: number; restSec: number; notes?: string }
export interface GenDay { name: string; slots: GenSlot[]; minutes: number }
export interface GeneratedPlan {
  name: string; weeks: number; split: Exclude<SplitPref, 'auto'>;
  days: GenDay[];
  /** Séries diretas por semana por músculo. */
  volume: Partial<Record<Muscle, number>>;
  warnings: string[];
}

// ------------------------------------------------------------------ tipos de "slot"

type SlotType =
  | 'chest_flat' | 'chest_incline' | 'chest_iso' | 'back_vertical' | 'back_horizontal' | 'shoulder_press'
  | 'side_delt' | 'rear_delt' | 'triceps' | 'triceps_overhead' | 'biceps' | 'biceps_stretch'
  | 'quad_compound' | 'quad_iso' | 'single_leg' | 'hinge' | 'ham_curl' | 'glute' | 'calves' | 'abs' | 'traps';

interface SlotDef { muscle: Muscle; compound: boolean; candidates: string[] }

/** Candidatos por ordem de preferência (estímulo/fadiga, estabilidade, progressão fácil). */
const SLOTS: Record<SlotType, SlotDef> = {
  chest_flat: { muscle: 'Peito', compound: true, candidates: ['supino-barra', 'supino-plano-halteres', 'supino-maquina', 'dips', 'flexoes'] },
  chest_incline: { muscle: 'Peito', compound: true, candidates: ['supino-inclinado-halteres', 'supino-inclinado-smith', 'supino-inclinado-barra', 'supino-inclinado-maquina', 'flexoes'] },
  chest_iso: { muscle: 'Peito', compound: false, candidates: ['cruzamento-cabos', 'peck-deck', 'cruzamento-baixo', 'aberturas-halteres'] },
  back_vertical: { muscle: 'Costas', compound: true, candidates: ['puxada-frente', 'elevacoes', 'puxada-pega-neutra', 'elevacoes-supinadas', 'puxada-unilateral', 'pullover-cabo'] },
  back_horizontal: { muscle: 'Costas', compound: true, candidates: ['remada-peito-apoiado', 'remada-sentada', 'remada-halter', 'remada-barra', 'remada-maquina', 'remada-cabo-unilateral', 'remada-t', 'remada-invertida'] },
  shoulder_press: { muscle: 'Ombros', compound: true, candidates: ['press-ombros-halteres', 'press-ombros-maquina', 'press-militar', 'press-smith', 'press-arnold'] },
  side_delt: { muscle: 'Ombros', compound: false, candidates: ['elevacoes-laterais-cabo', 'elevacoes-laterais', 'elevacoes-laterais-maquina', 'y-raise'] },
  rear_delt: { muscle: 'Ombros', compound: false, candidates: ['reverse-peck-deck', 'face-pull', 'aberturas-invertidas'] },
  triceps: { muscle: 'Tríceps', compound: false, candidates: ['triceps-corda', 'triceps-barra', 'triceps-unilateral-cabo', 'dips-banco', 'kickback'] },
  triceps_overhead: { muscle: 'Tríceps', compound: false, candidates: ['triceps-overhead', 'extensao-overhead-halter', 'skullcrusher', 'supino-pega-fechada'] },
  biceps: { muscle: 'Bíceps', compound: false, candidates: ['curl-cabo', 'curl-ez', 'curl-halteres', 'curl-barra', 'curl-maquina', 'curl-martelo'] },
  biceps_stretch: { muscle: 'Bíceps', compound: false, candidates: ['curl-inclinado', 'curl-bayesian', 'curl-scott', 'curl-martelo', 'curl-aranha'] },
  quad_compound: { muscle: 'Quadríceps', compound: true, candidates: ['hack-squat', 'agachamento', 'pendulum-squat', 'leg-press', 'agachamento-smith', 'belt-squat', 'agachamento-goblet'] },
  quad_iso: { muscle: 'Quadríceps', compound: false, candidates: ['extensao-pernas', 'sissy-squat', 'agachamento-goblet', 'bulgaro', 'step-up'] },
  single_leg: { muscle: 'Quadríceps', compound: true, candidates: ['bulgaro', 'afundos', 'step-up', 'leg-press'] },
  hinge: { muscle: 'Isquiotibiais', compound: true, candidates: ['rdl', 'rdl-halteres', 'good-morning', 'nordic', 'curl-femoral-deitado', 'curl-femoral-sentado'] },
  ham_curl: { muscle: 'Isquiotibiais', compound: false, candidates: ['curl-femoral-sentado', 'curl-femoral-deitado', 'curl-femoral-pe', 'nordic', 'rdl-halteres'] },
  glute: { muscle: 'Glúteos', compound: false, candidates: ['hip-thrust', 'hip-thrust-maquina', 'abducao', 'kickback-cabo', 'ponte-gluteo'] },
  calves: { muscle: 'Gémeos', compound: false, candidates: ['gemeos-pe', 'gemeos-leg-press', 'gemeos-smith', 'gemeos-sentado', 'gemeos-unilateral'] },
  abs: { muscle: 'Abdominais', compound: false, candidates: ['crunch-cabo', 'elevacao-pernas', 'crunch-maquina', 'roda-abdominal', 'abdominal-declinado', 'elevacao-joelhos', 'prancha', 'pallof-press', 'lenhador-cabo'] },
  traps: { muscle: 'Trapézio', compound: false, candidates: ['encolhimentos', 'encolhimentos-barra'] }
};

/** Exercícios que mais carregam cada zona (excluídos quando há limitação). */
const STRESS: Record<Limitation, string[]> = {
  ombro: ['dips', 'dips-banco', 'press-militar', 'press-smith', 'supino-barra', 'supino-inclinado-barra', 'supino-declinado', 'pullover-halter', 'elevacoes-frontais', 'press-arnold', 'skullcrusher'],
  lombar: ['peso-morto', 'remada-barra', 'remada-pendlay', 'remada-t', 'good-morning', 'agachamento', 'agachamento-frontal', 'rack-pull', 'hiperextensoes', 'rdl', 'press-militar'],
  joelho: ['agachamento', 'agachamento-frontal', 'agachamento-smith', 'hack-squat', 'pendulum-squat', 'sissy-squat', 'afundos', 'bulgaro', 'step-up', 'extensao-pernas', 'agachamento-goblet'],
  cotovelo: ['skullcrusher', 'triceps-overhead', 'extensao-overhead-halter', 'supino-pega-fechada', 'dips-banco', 'curl-barra', 'dips'],
  punho: ['curl-barra', 'supino-pega-fechada', 'flexoes', 'curl-pulso', 'curl-pulso-invertido', 'agachamento-frontal', 'skullcrusher']
};

/** Em força, o primeiro composto do dia é o levantamento com barra (especificidade), se o equipamento e as limitações o permitirem. */
const STRENGTH_FIRST: Partial<Record<SlotType, string[]>> = {
  quad_compound: ['agachamento', 'agachamento-frontal'],
  chest_flat: ['supino-barra'],
  chest_incline: ['supino-inclinado-barra'],
  hinge: ['peso-morto', 'rdl'],
  back_horizontal: ['remada-barra', 'remada-pendlay'],
  back_vertical: ['elevacoes'],
  shoulder_press: ['press-militar'],
  single_leg: ['agachamento']
};

// ------------------------------------------------------------------ divisões

type DayTpl = { name: string; slots: SlotType[] };

const FULL: DayTpl[] = [
  { name: 'Full body A', slots: ['quad_compound', 'chest_flat', 'back_vertical', 'ham_curl', 'side_delt', 'triceps', 'abs'] },
  { name: 'Full body B', slots: ['hinge', 'chest_incline', 'back_horizontal', 'quad_iso', 'rear_delt', 'biceps', 'calves'] },
  { name: 'Full body C', slots: ['single_leg', 'shoulder_press', 'back_vertical', 'chest_iso', 'ham_curl', 'biceps_stretch', 'triceps_overhead'] }
];
const UPPER_A: DayTpl = { name: 'Upper A', slots: ['chest_flat', 'back_vertical', 'shoulder_press', 'back_horizontal', 'side_delt', 'triceps', 'biceps'] };
const UPPER_B: DayTpl = { name: 'Upper B', slots: ['back_horizontal', 'chest_incline', 'back_vertical', 'chest_iso', 'rear_delt', 'side_delt', 'biceps_stretch', 'triceps_overhead'] };
const LOWER_A: DayTpl = { name: 'Lower A', slots: ['quad_compound', 'hinge', 'quad_iso', 'ham_curl', 'calves', 'abs'] };
const LOWER_B: DayTpl = { name: 'Lower B', slots: ['hinge', 'single_leg', 'ham_curl', 'quad_iso', 'glute', 'calves', 'abs'] };
const PUSH: DayTpl = { name: 'Push', slots: ['chest_flat', 'shoulder_press', 'chest_incline', 'side_delt', 'triceps', 'triceps_overhead'] };
const PULL: DayTpl = { name: 'Pull', slots: ['back_vertical', 'back_horizontal', 'rear_delt', 'traps', 'biceps', 'biceps_stretch'] };
const LEGS: DayTpl = { name: 'Legs', slots: ['quad_compound', 'hinge', 'quad_iso', 'ham_curl', 'calves', 'abs'] };
const PUSH_B: DayTpl = { name: 'Push B', slots: ['chest_incline', 'chest_flat', 'chest_iso', 'side_delt', 'triceps_overhead', 'triceps'] };
const PULL_B: DayTpl = { name: 'Pull B', slots: ['back_horizontal', 'back_vertical', 'rear_delt', 'biceps_stretch', 'biceps'] };
const LEGS_B: DayTpl = { name: 'Legs B', slots: ['hinge', 'single_leg', 'ham_curl', 'quad_iso', 'glute', 'calves', 'abs'] };

export const SPLIT_LABEL: Record<Exclude<SplitPref, 'auto'>, string> = { fullbody: 'Full body', upperlower: 'Upper / Lower', ppl: 'Push / Pull / Legs' };

export function chooseSplit(a: Pick<Answers, 'days' | 'split'>): Exclude<SplitPref, 'auto'> {
  if (a.split !== 'auto') return a.split;
  if (a.days <= 3) return 'fullbody';
  if (a.days === 4) return 'upperlower';
  return a.days === 5 ? 'upperlower' : 'ppl';
}

function templates(split: Exclude<SplitPref, 'auto'>, days: number): DayTpl[] {
  const n = Math.min(6, Math.max(2, Math.round(days)));
  if (split === 'fullbody') return Array.from({ length: n }, (_, i) => FULL[i % FULL.length]);
  if (split === 'upperlower') {
    if (n === 2) return [{ ...UPPER_A, name: 'Upper' }, { ...LOWER_A, name: 'Lower' }];
    if (n === 3) return [UPPER_A, LOWER_A, { ...FULL[2], name: 'Full body' }];
    if (n === 5) return [UPPER_A, LOWER_A, PUSH, PULL, LEGS_B];
    const base = [UPPER_A, LOWER_A, UPPER_B, LOWER_B];
    return n === 4 ? base : [...base, PUSH_B, PULL_B].slice(0, n);
  }
  if (n === 2) return [{ ...UPPER_A, name: 'Upper' }, { ...LOWER_A, name: 'Lower' }];
  if (n === 3) return [PUSH, PULL, LEGS];
  if (n === 4) return [PUSH, PULL, LEGS, { ...UPPER_B, name: 'Upper' }];
  if (n === 5) return [PUSH, PULL, LEGS, { ...UPPER_B, name: 'Upper' }, LOWER_B];
  return [PUSH, PULL, LEGS, PUSH_B, PULL_B, LEGS_B];
}

// ------------------------------------------------------------------ volume e esquema de reps

/** Séries diretas por semana (avançado, hipertrofia). */
const BASE_VOLUME: Partial<Record<Muscle, number>> = {
  Peito: 16, Costas: 18, Ombros: 16, Bíceps: 12, Tríceps: 12, Quadríceps: 16, Isquiotibiais: 12, Glúteos: 6, Gémeos: 10, Abdominais: 8, Trapézio: 6
};

const PRIORITY_MUSCLES: Record<Priority, Muscle[]> = {
  Peito: ['Peito'], Costas: ['Costas'], Ombros: ['Ombros'], Braços: ['Bíceps', 'Tríceps'], Pernas: ['Quadríceps', 'Isquiotibiais'],
  Glúteos: ['Glúteos'], Gémeos: ['Gémeos'], Abdominais: ['Abdominais']
};

function weeklyTarget(m: Muscle, a: Answers, prio: Set<Muscle>): number {
  const base = BASE_VOLUME[m] ?? 6;
  const goal = a.goal === 'manutencao' ? 0.55 : a.goal === 'forca' ? 0.85 : 1;
  const exp = a.experience === 'intermedio' ? 0.8 : 1;
  return base * goal * exp * (prio.has(m) ? 1.3 : 1);
}

/** Músculos pequenos/de apoio: menos séries por sessão e descanso mais curto (recuperam depressa e fadigam pouco o resto). */
const SMALL: Muscle[] = ['Abdominais', 'Gémeos', 'Trapézio', 'Antebraço'];

/**
 * Esquema de reps/RIR/descanso. Descanso: 150 s no primeiro composto (210 s em força), 120 s nos
 * outros compostos, 90 s nos isolamentos e 60 s nos músculos pequenos. Acima de ~90–120 s a diferença
 * na hipertrofia é pequena; o tempo poupado vai para séries nos grandes grupos.
 */
function scheme(a: Answers, def: SlotDef, firstCompound: boolean): Omit<GenSlot, 'exerciseId' | 'sets'> {
  const rirC = a.experience === 'intermedio' ? 3 : 2;
  if (!def.compound) {
    const small = SMALL.includes(def.muscle);
    return { repMin: 10, repMax: 15, rirTarget: a.goal === 'manutencao' ? 2 : 1, restSec: small ? 60 : a.goal === 'manutencao' ? 75 : 90 };
  }
  if (a.goal === 'forca' && firstCompound) return { repMin: 4, repMax: 6, rirTarget: 2, restSec: 210 };
  const rest = firstCompound ? 150 : 120;
  if (a.goal === 'manutencao') return { repMin: 6, repMax: 10, rirTarget: rirC, restSec: 120 };
  return { repMin: 6, repMax: 10, rirTarget: rirC, restSec: rest };
}

/** Minutos estimados para uma série: execução (~45 s compostos, ~35 s isolamento) + descanso. */
const setMinutes = (s: GenSlot, compound: boolean) => ((compound ? 45 : 35) + s.restSec) / 60;
const WARMUP_MIN = 8;

// ------------------------------------------------------------------ gerador

export function generatePlan(a: Answers, library: LibEx[], seed = 0): GeneratedPlan {
  const warnings: string[] = [];
  const split = chooseSplit(a);
  const tpls = templates(split, a.days);
  const prio = new Set(a.priorities.flatMap(p => PRIORITY_MUSCLES[p]));
  const lib = new Map(library.filter(e => !e.archived).map(e => [e.id, e]));
  const allowed = new Set(a.equipment);
  const banned = new Set(a.limitations.flatMap(l => STRESS[l]));
  const usable = (id: string) => { const e = lib.get(id); return !!e && allowed.has(e.equipment) && !banned.has(id); };

  // Glúteos/gémeos/abdominais como prioridade: garantir pelo menos um slot por dia de pernas/full body.
  const days = tpls.map(t => ({ name: t.name, slots: [...t.slots] }));
  const ensure = (type: SlotType, where: (d: DayTpl) => boolean) => {
    for (const d of days) if (where(d) && !d.slots.includes(type)) d.slots.push(type);
  };
  const isLower = (d: DayTpl) => d.slots.includes('quad_compound') || d.slots.includes('hinge') || d.slots.includes('single_leg');
  if (prio.has('Glúteos')) ensure('glute', isLower);
  if (prio.has('Gémeos')) ensure('calves', isLower);
  if (prio.has('Abdominais')) ensure('abs', isLower);

  // Prioridades sobem para logo a seguir ao primeiro exercício do dia.
  for (const d of days) {
    const [first, ...rest] = d.slots;
    const isP = (t: SlotType) => prio.has(SLOTS[t].muscle);
    d.slots = [first, ...rest.filter(isP), ...rest.filter(t => !isP(t))];
  }

  // Escolher exercícios: variar entre dias para o mesmo tipo; seed roda entre os 3 melhores.
  const occurrences = new Map<SlotType, number>();
  const chosen = days.map(d => {
    const used = new Set<string>();
    const out: { type: SlotType; id: string }[] = [];
    let firstCompound = true;
    for (const type of d.slots) {
      const heavy = a.goal === 'forca' && SLOTS[type].compound && firstCompound;
      if (SLOTS[type].compound) firstCompound = false;
      const strong = heavy ? (STRENGTH_FIRST[type] ?? []).filter(id => usable(id) && !used.has(id)) : [];
      const pool = SLOTS[type].candidates.filter(id => usable(id) && !used.has(id));
      if (!pool.length && !strong.length) { warnings.push(`Sem exercício disponível para ${label(type)} em ${d.name} (equipamento ou limitações).`); continue; }
      const occ = occurrences.get(type) ?? 0;
      occurrences.set(type, occ + 1);
      const top = Math.min(3, pool.length);
      const id = strong.length ? strong[0] : pool[(occ + seed) % top];
      used.add(id);
      out.push({ type, id });
    }
    return { name: d.name, items: out };
  });

  // Nº de exercícios que cabem na sessão. Corta primeiro o que é redundante
  // (músculo repetido no dia, isolamentos), nunca o último exercício da semana de um músculo.
  const MAJOR = new Set<Muscle>(['Peito', 'Costas', 'Quadríceps', 'Isquiotibiais']);
  const maxSlots = a.minutes <= 45 ? 5 : a.minutes <= 60 ? 6 : a.minutes <= 75 ? 7 : 8;
  // Músculo efetivo = o do exercício escolhido na biblioteca (peso morto no slot de hinge conta costas).
  const mus = (it: { type: SlotType; id: string }): Muscle => lib.get(it.id)?.muscle ?? SLOTS[it.type].muscle;
  const weekCount = () => {
    const c = new Map<Muscle, number>();
    for (const d of chosen) for (const it of d.items) c.set(mus(it), (c.get(mus(it)) ?? 0) + 1);
    return c;
  };
  for (const d of chosen) {
    while (d.items.length > maxSlots) {
      const wc = weekCount();
      const score = (it: { type: SlotType; id: string }, i: number) => {
        const def = SLOTS[it.type];
        const m = mus(it);
        // redundante = mesmo músculo e mesmo papel no dia (2 compostos de costas; laterais + posteriores)
        // (deltoide lateral e posterior são papéis diferentes: não contam como repetidos)
        const DISTINCT: SlotType[] = ['side_delt', 'rear_delt'];
        const role = (t: SlotType) => (DISTINCT.includes(t) ? t : `${SLOTS[t].muscle}|${SLOTS[t].compound}`);
        const dup = d.items.filter(x => role(x.type) === role(it.type)).length > 1;
        // isolamento de um músculo que já tem composto nesse dia (ex.: cruzamento depois de supino) é o
        // primeiro a sair; exceto deltoides, que os presses não substituem.
        const covered = !def.compound && it.type !== 'side_delt' && it.type !== 'rear_delt'
          && d.items.some(x => SLOTS[x.type].compound && mus(x) === m);
        // o último exercício da semana de um grande grupo nunca sai; nos outros músculos é só uma preferência
        // e os grandes grupos mantêm frequência 2×/semana antes de um músculo pequeno ter o seu isolamento
        const k = wc.get(m) ?? 0;
        const last = k <= 1 ? (MAJOR.has(m) ? -30 : SMALL.includes(m) ? -1 : -2) : MAJOR.has(m) && def.compound && k <= 2 ? -3 : 0;
        // puxar ≥ empurrar e cadeia posterior ≥ anterior: em empate, sai primeiro o peito/quadríceps
        // e protege-se o que manteria o equilíbrio (costas ≥ peito, isquiotibiais ≥ ½ quadríceps, em nº de exercícios)
        const n = (x: Muscle) => wc.get(x) ?? 0;
        const posterior = m === 'Costas' ? (n('Costas') < n('Peito') ? -5 : -1)
          : m === 'Isquiotibiais' ? (n('Isquiotibiais') * 2 <= n('Quadríceps') ? -5 : -1) : 0;
        return (def.compound ? 0 : 1) + (dup ? 2.5 : 0) + (covered ? 1.5 : 0) + last + posterior
          + (prio.has(m) ? -10 : 0) + (i === 0 ? -20 : 0) + i * 0.1;
      };
      let worst = 0;
      d.items.forEach((it, i) => { if (score(it, i) > score(d.items[worst], worst)) worst = i; });
      d.items.splice(worst, 1);
    }
  }

  // Distribuir o volume semanal pelos slots de cada músculo.
  const count = weekCount();
  const maxSets = a.goal === 'manutencao' ? 3 : 5;
  const built: { name: string; slots: (GenSlot & { compound: boolean; muscle: Muscle })[] }[] = chosen.map(d => {
    let firstCompound = true;
    return {
      name: d.name,
      slots: d.items.map(it => {
        const def = SLOTS[it.type];
        const m = mus(it);
        const n = count.get(m) ?? 1;
        // Teto por exercício: 5 nos compostos, 4 nos isolamentos, 3 nos músculos pequenos (salvo prioridade).
        const cap = Math.min(maxSets, def.compound ? 5 : SMALL.includes(m) && !prio.has(m) ? 3 : 4);
        const sets = Math.max(2, Math.min(cap, Math.round(weeklyTarget(m, a, prio) / n)));
        const sc = scheme(a, def, def.compound && firstCompound);
        if (def.compound) firstCompound = false;
        // volume conta pelo músculo do exercício na biblioteca (o mesmo que a Evolução usa)
        return { exerciseId: it.id, sets, ...sc, compound: def.compound, muscle: m };
      })
    };
  });

  // Encaixar no tempo: tira séries ao músculo que está mais acima do seu alvo semanal
  // (equilíbrio), primeiro sem descer compostos abaixo de 3 e isolamentos abaixo de 2.
  const budget = a.minutes;
  type BuiltSlot = typeof built[number]['slots'][number];
  const minutesOf = (ss: BuiltSlot[]) => WARMUP_MIN + ss.reduce((t, s) => t + s.sets * setMinutes(s, s.compound), 0);
  const weekVol = new Map<Muscle, number>();
  for (const d of built) for (const s of d.slots) weekVol.set(s.muscle, (weekVol.get(s.muscle) ?? 0) + s.sets);
  // Prioridades e grandes grupos pesam mais: com pouco tempo, perdem séries depois dos braços e dos
  // músculos pequenos (que também recebem trabalho indireto dos compostos).
  // Trabalho indireto (0,5 por série em que o músculo é secundário): os braços já recebem parte do
  // estímulo nos presses e remadas, por isso perdem séries diretas antes do peito/costas.
  const secondaryOf = (id: string): Muscle[] => (EXERCISE_INFO[id] ?? EXTRA_INFO[id])?.secondary ?? [];
  // Só nos braços: o deltoide lateral/posterior quase não trabalha nos presses e remadas.
  const indirect = (m: Muscle) => m !== 'Bíceps' && m !== 'Tríceps' ? 0 : built.reduce((t, d) => t + d.slots.reduce((u, s) => u + (secondaryOf(s.exerciseId).includes(m) ? s.sets / 2 : 0), 0), 0);
  const ratio = (m: Muscle) => (((weekVol.get(m) ?? 0) + indirect(m)) / weeklyTarget(m, a, prio)) * (prio.has(m) ? 0.7 : MAJOR.has(m) ? 0.8 : 1);
  const floors: ((s: BuiltSlot) => number)[] = [s => (s.compound ? 3 : 2), () => 2];
  for (const d of built) {
    let guard = 300;
    while (minutesOf(d.slots) > budget && guard-- > 0) {
      let cut: BuiltSlot | undefined;
      for (const floor of floors) {
        cut = d.slots.filter(s => s.sets > floor(s))
          .sort((x, y) => (ratio(y.muscle) - ratio(x.muscle)) || (Number(x.compound) - Number(y.compound)) || (y.sets - x.sets))[0];
        if (cut) break;
      }
      if (cut) { cut.sets--; weekVol.set(cut.muscle, (weekVol.get(cut.muscle) ?? 0) - 1); continue; }
      if (d.slots.length <= 4) break;
      const idx = d.slots.map((s, i) => ({ s, i })).reverse().find(x => !prio.has(x.s.muscle))?.i ?? d.slots.length - 1;
      const [gone] = d.slots.splice(idx, 1);
      weekVol.set(gone.muscle, (weekVol.get(gone.muscle) ?? 0) - gone.sets);
    }
  }

  const volume: Partial<Record<Muscle, number>> = {};
  for (const d of built) for (const s of d.slots) volume[s.muscle] = (volume[s.muscle] ?? 0) + s.sets;

  // Aviso honesto quando o tempo/dias não chegam para o volume mínimo nos grandes grupos.
  const minVol = a.goal === 'manutencao' ? 4 : a.goal === 'forca' ? 8 : 10;
  const low = (['Peito', 'Costas', 'Quadríceps', 'Isquiotibiais'] as Muscle[])
    .filter(m => (volume[m] ?? 0) < minVol);
  if (low.length) {
    warnings.push(`Volume baixo para ${a.goal === 'manutencao' ? 'manter' : 'progredir'}: ${low.map(m => `${m.toLowerCase()} ${volume[m] ?? 0}`).join(', ')} séries/semana `
      + `(referência: ${minVol} ou mais). Mais tempo por treino ou mais um dia resolve.`);
  }

  const goalName = a.goal === 'forca' ? 'Força' : a.goal === 'manutencao' ? 'Manutenção' : 'Hipertrofia';
  const weeks = Math.min(8, Math.max(3, Math.round(a.weeks)));
  return {
    name: `${goalName} · ${SPLIT_LABEL[split]} ${built.length}×`,
    weeks, split,
    days: built.map(d => ({
      name: d.name,
      minutes: Math.round(minutesOf(d.slots)),
      slots: d.slots.map(({ compound: _c, muscle: _m, ...s }) => s)
    })),
    volume, warnings: [...new Set(warnings)]
  };
}

function label(t: SlotType): string {
  const L: Record<SlotType, string> = {
    chest_flat: 'peito (supino)', chest_incline: 'peito superior', chest_iso: 'peito (isolamento)', back_vertical: 'costas (puxada)',
    back_horizontal: 'costas (remada)', shoulder_press: 'ombros (press)', side_delt: 'deltoide lateral', rear_delt: 'deltoide posterior',
    triceps: 'tríceps', triceps_overhead: 'tríceps (acima da cabeça)', biceps: 'bíceps', biceps_stretch: 'bíceps (alongado)',
    quad_compound: 'quadríceps', quad_iso: 'quadríceps (isolamento)', single_leg: 'pernas (unilateral)', hinge: 'isquiotibiais (dobradiça)',
    ham_curl: 'isquiotibiais (curl)', glute: 'glúteos', calves: 'gémeos', abs: 'abdominais', traps: 'trapézio'
  };
  return L[t];
}

/** Para os testes: todos os ids referidos pelo gerador. */
export const GENERATOR_IDS = [...new Set([...Object.values(SLOTS).flatMap(s => s.candidates), ...Object.values(STRESS).flat()])];

/**
 * Alternativas a um exercício para a troca no treino: os outros candidatos dos padrões de movimento
 * em que ele aparece, pela ordem de preferência do gerador (ex.: supino com barra → halteres, máquina…).
 */
export function alternativesFor(exerciseId: string): string[] {
  const out: string[] = [];
  for (const def of Object.values(SLOTS)) {
    if (!def.candidates.includes(exerciseId)) continue;
    for (const id of def.candidates) if (id !== exerciseId && !out.includes(id)) out.push(id);
  }
  return out;
}
