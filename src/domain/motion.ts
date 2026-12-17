import type { Equipment, Muscle } from '../db/types';

/**
 * Animações esquemáticas dos exercícios.
 *
 * Cada padrão de movimento define duas posturas (início e ponto de viragem) por ângulos
 * das articulações; o boneco é calculado por cinemática direta (e inversa para mãos/pés
 * presos a um ponto fixo: chão, barra, plataforma). Assim 111 exercícios cabem em ~45
 * padrões sem ficheiros de imagem, funcionam offline e o comprimento dos segmentos
 * mantém-se correto em qualquer fotograma.
 *
 * Convenções (coordenadas SVG, y para baixo; vista lateral com a frente para a direita):
 *  - membros: ângulo absoluto medido a partir da vertical para baixo, + = para a frente;
 *  - tronco: ângulo a partir da vertical para cima, + = inclinado para a frente.
 */

export type Pt = [number, number];
export const SEG = { torso: 50, neck: 7, head: 9, ua: 29, fa: 27, hand: 7, th: 40, sh: 38, foot: 13 } as const;

const rad = (d: number) => (d * Math.PI) / 180;
const down = (deg: number, len: number): Pt => [Math.sin(rad(deg)) * len, Math.cos(rad(deg)) * len];
const up = (deg: number, len: number): Pt => [Math.sin(rad(deg)) * len, -Math.cos(rad(deg)) * len];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const angleOf = (v: Pt) => (Math.atan2(v[0], v[1]) * 180) / Math.PI;

/** Cinemática inversa de dois segmentos. `bend` escolhe o lado para onde dobra a articulação. */
export function ik(root: Pt, target: Pt, a: number, b: number, bend: 1 | -1): [Pt, Pt] {
  const v = sub(target, root);
  const raw = Math.hypot(v[0], v[1]) || 1e-6;
  const d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, raw));
  const ux = v[0] / raw, uy = v[1] / raw;
  const cosA = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)));
  const A = Math.acos(cosA) * bend;
  const jx = ux * Math.cos(A) - uy * Math.sin(A), jy = ux * Math.sin(A) + uy * Math.cos(A);
  const joint: Pt = [root[0] + jx * a, root[1] + jy * a];
  const end: Pt = [root[0] + ux * d, root[1] + uy * d];
  return [joint, end];
}

type SideJoint = 'hip' | 'ankle' | 'ankle2' | 'wrist' | 'knee' | 'shoulder' | 'toe' | 'elbow';

export interface SidePose {
  t: number; ua: number; fa: number; th: number; sh: number;
  /** Segunda perna (a mais afastada). Por omissão igual à primeira. */
  th2?: number; sh2?: number;
  /** Pé: ângulo a partir da vertical (90 = pé paralelo ao chão). */
  ft?: number;
  /** Mão (flexão do punho). Por omissão segue o antebraço. */
  hd?: number;
  /** Braços relativos ao tronco (abdominais, hiperextensões). */
  rel?: boolean;
  anchor: SideJoint; at: Pt;
  /** Alvos fixos (cinemática inversa). `hip` = mãos seguram a barra na anca. */
  hand?: Pt | 'hip'; foot?: Pt; foot2?: Pt;
  /** Lado para onde dobram cotovelos/joelhos nos alvos fixos. */
  eb?: 1 | -1; kb?: 1 | -1;
}

export interface FrontPose {
  /** Abdução do braço no plano frontal (0 = ao longo do corpo, 90 = horizontal, 180 = acima da cabeça). */
  a: number;
  /** Antebraço no plano frontal (por omissão = a). */
  fa?: number;
  /** Rotação horizontal: 0 = braços para o lado, 90 = para a frente (encurtados em perspetiva). */
  yaw?: number;
  /** Abdução das pernas. */
  l?: number;
  seated?: boolean;
  /** Encolher os ombros (negativo = sobe). */
  shrug?: number;
  at: Pt;
}

export type Tool = 'auto' | 'bar' | 'db' | 'handle' | 'none' | 'wheel' | 'hipbar' | 'platform';
export type Prop = { k: 'line'; a: Pt; b: Pt; w?: number } | { k: 'circle'; c: Pt; r: number };

interface MotionBase { label: string; tool?: Tool; props?: Prop[]; cable?: Pt; floor?: number | null }
export type Motion =
  | (MotionBase & { view: 'side'; from: SidePose; to: SidePose })
  | (MotionBase & { view: 'front'; from: FrontPose; to: FrontPose });

export interface SideFrame {
  view: 'side';
  hip: Pt; knee: Pt; ankle: Pt; toe: Pt; knee2: Pt; ankle2: Pt; toe2: Pt;
  shoulder: Pt; head: Pt; elbow: Pt; wrist: Pt; handTip: Pt; split: boolean;
}
export interface FrontFrame {
  view: 'front';
  pelvis: Pt; neck: Pt; head: Pt;
  sh: [Pt, Pt]; el: [Pt, Pt]; wr: [Pt, Pt]; hip: [Pt, Pt]; kn: [Pt, Pt]; an: [Pt, Pt];
}
export type Frame = SideFrame | FrontFrame;

export function solveSide(p: SidePose): SideFrame {
  const O: Pt = [0, 0];
  const shoulder = up(p.t, SEG.torso);
  const head = add(shoulder, up(p.t, SEG.neck + SEG.head));
  const th2 = p.th2 ?? p.th, sh2 = p.sh2 ?? p.sh;
  let knee = down(p.th, SEG.th), ankle = add(knee, down(p.sh, SEG.sh));
  let knee2 = down(th2, SEG.th), ankle2 = add(knee2, down(sh2, SEG.sh));
  const ua = p.rel ? p.t + p.ua : p.ua, fa = p.rel ? p.t + p.fa : p.fa;
  let elbow = add(shoulder, down(ua, SEG.ua)), wrist = add(elbow, down(fa, SEG.fa));
  const ft = p.ft ?? 90;
  const toe = add(ankle, down(ft, SEG.foot));
  const J: Record<SideJoint, Pt> = { hip: O, ankle, ankle2, wrist, knee, shoulder, toe, elbow };
  const off = sub(p.at, J[p.anchor]);
  const T = (q: Pt) => add(q, off);
  const hip = T(O);
  const S = T(shoulder);
  knee = T(knee); ankle = T(ankle); knee2 = T(knee2); ankle2 = T(ankle2); elbow = T(elbow); wrist = T(wrist);
  if (p.foot) [knee, ankle] = ik(hip, p.foot, SEG.th, SEG.sh, p.kb ?? -1);
  if (p.foot2) [knee2, ankle2] = ik(hip, p.foot2, SEG.th, SEG.sh, p.kb ?? -1);
  else if (p.foot && p.th2 === undefined) { knee2 = knee; ankle2 = ankle; }
  if (p.hand) {
    const target: Pt = p.hand === 'hip' ? add(hip, [3, -5]) : p.hand;
    [elbow, wrist] = ik(S, target, SEG.ua, SEG.fa, p.eb ?? 1);
  }
  const faAbs = angleOf(sub(wrist, elbow));
  return {
    view: 'side', hip, knee, ankle, knee2, ankle2,
    toe: add(ankle, down(ft, SEG.foot)), toe2: add(ankle2, down(ft, SEG.foot)),
    shoulder: S, head: T(head), elbow, wrist,
    handTip: add(wrist, down(p.hd ?? faAbs, SEG.hand)),
    split: p.th2 !== undefined || !!p.foot2
  };
}

export function solveFront(p: FrontPose): FrontFrame {
  const [cx, cy] = p.at;
  const shY = cy - SEG.torso + (p.shrug ?? 0);
  const yaw = rad(p.yaw ?? 0), fa = p.fa ?? p.a, l = rad(p.l ?? 0);
  const side = (s: 1 | -1) => {
    const sh: Pt = [cx + s * 14, shY];
    const el = add(sh, [s * SEG.ua * Math.sin(rad(p.a)) * Math.cos(yaw), SEG.ua * Math.cos(rad(p.a))]);
    const wr = add(el, [s * SEG.fa * Math.sin(rad(fa)) * Math.cos(yaw), SEG.fa * Math.cos(rad(fa))]);
    const hip: Pt = [cx + s * 8, cy];
    const kn: Pt = p.seated ? add(hip, [s * (2 + SEG.th * Math.sin(l)), 6]) : add(hip, [s * SEG.th * Math.sin(l), SEG.th * Math.cos(l)]);
    const an: Pt = p.seated ? add(kn, [0, SEG.sh]) : add(kn, [s * SEG.sh * Math.sin(l), SEG.sh * Math.cos(l)]);
    return { sh, el, wr, hip, kn, an };
  };
  const L = side(-1), R = side(1);
  return {
    view: 'front', pelvis: [cx, cy], neck: [cx, cy - SEG.torso - 2], head: [cx, cy - SEG.torso - SEG.neck - SEG.head],
    sh: [L.sh, R.sh], el: [L.el, R.el], wr: [L.wr, R.wr], hip: [L.hip, R.hip], kn: [L.kn, R.kn], an: [L.an, R.an]
  };
}

/** Interpola todas as propriedades numéricas (e pontos) entre duas posturas. */
export function lerpPose<P extends object>(a: P, b: P, k: number): P {
  const out: Record<string, unknown> = { ...(a as Record<string, unknown>) };
  for (const key of Object.keys(b)) {
    const va = (a as Record<string, unknown>)[key], vb = (b as Record<string, unknown>)[key];
    if (typeof va === 'number' && typeof vb === 'number') out[key] = va + (vb - va) * k;
    else if (Array.isArray(va) && Array.isArray(vb)) out[key] = [va[0] + (vb[0] - va[0]) * k, va[1] + (vb[1] - va[1]) * k];
    else if (va === undefined) out[key] = vb;
  }
  return out as unknown as P;
}

/** Fase do ciclo (0..1) → posição entre início (0) e viragem (1), com pausas e suavização. */
export function cycle(phase: number): number {
  const p = ((phase % 1) + 1) % 1;
  const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
  if (p < 0.12) return 0;
  if (p < 0.47) return ease((p - 0.12) / 0.35);
  if (p < 0.59) return 1;
  return 1 - ease((p - 0.59) / 0.41);
}

export function frameAt(m: Motion, k: number): Frame {
  return m.view === 'side' ? solveSide(lerpPose(m.from, m.to, k)) : solveFront(lerpPose(m.from, m.to, k));
}

// ---------------------------------------------------------------- padrões

const FLOOR = 150;
const line = (a: Pt, b: Pt, w = 7): Prop => ({ k: 'line', a, b, w });
const STAND = { anchor: 'ankle' as const, at: [100, 146] as Pt, t: 0, th: 0, sh: 0 };
const SEATED = { anchor: 'hip' as const, at: [90, 108] as Pt, th: 90, sh: 0, foot: [128, 146] as Pt };
const SEAT: Prop[] = [line([64, 115], [108, 115]), line([86, 115], [86, FLOOR], 4)];
const BACKREST = (t: number): Prop => line(add([90, 108], [-Math.cos(rad(t)) * 9, -Math.sin(rad(t)) * 9]), add(add([90, 108], up(t, 56)), [-Math.cos(rad(t)) * 9, -Math.sin(rad(t)) * 9]));
/** Encosto ao longo do tronco (lado das costas) para posições deitado/inclinado. */
const pad = (hip: Pt, t: number, len = 62, back = -12, side: 1 | -1 = 1): Prop[] => {
  const n: Pt = [Math.cos(rad(t)) * 9 * side, Math.sin(rad(t)) * 9 * side];
  const a = add(add(hip, n), up(t, back)), b = add(add(hip, n), up(t, len));
  const low = a[1] > b[1] ? a : b;
  return [line(a, b), line(low, [low[0], FLOOR], 4)];
};
const BENCH: Prop[] = [line([38, 115], [150, 115]), line([52, 115], [52, FLOOR], 4), line([136, 115], [136, FLOOR], 4)];
const LYING = { anchor: 'hip' as const, at: [64, 106] as Pt, t: 90, th: 0, sh: 0, foot: [34, 146] as Pt, kb: 1 as const };
const PULLBAR = (y: number): Prop[] => [line([70, y], [140, y], 4)];

export const MOTIONS: Record<string, Motion> = {
  'press-flat': { label: 'Supino plano', view: 'side', props: BENCH,
    from: { ...LYING, ua: 8, fa: 180 }, to: { ...LYING, ua: 180, fa: 180 } },
  'press-incline': { label: 'Supino inclinado', view: 'side', props: pad([96, 110], -52, 62, -10, -1),
    from: { anchor: 'hip', at: [96, 110], t: -52, th: 0, sh: 0, foot: [140, 146], ua: 4, fa: 178 },
    to: { anchor: 'hip', at: [96, 110], t: -52, th: 0, sh: 0, foot: [140, 146], ua: 180, fa: 180 } },
  'press-decline': { label: 'Supino declinado', view: 'side', props: [line([34, 96], [150, 122]), line([52, 100], [52, FLOOR], 4), line([136, 119], [136, FLOOR], 4)],
    from: { anchor: 'hip', at: [60, 91], t: 103, th: 0, sh: 0, foot: [38, 120], kb: 1, ua: 12, fa: 180 },
    to: { anchor: 'hip', at: [60, 91], t: 103, th: 0, sh: 0, foot: [38, 120], kb: 1, ua: 182, fa: 182 } },
  'press-machine': { label: 'Press horizontal sentado', view: 'side', props: [...SEAT, BACKREST(-12)],
    from: { ...SEATED, t: -12, ua: -40, fa: 90 }, to: { ...SEATED, t: -12, ua: 85, fa: 88 } },
  'pushup': { label: 'Flexões', view: 'side', tool: 'none',
    from: { anchor: 'ankle', at: [36, 146], t: 64, th: -64, sh: -64, ft: 140, ua: 0, fa: 0, hand: [151, 146], eb: 1 },
    to: { anchor: 'ankle', at: [36, 146], t: 83, th: -83, sh: -83, ft: 160, ua: 0, fa: 0, hand: [151, 146], eb: 1 } },
  'dips': { label: 'Dips', view: 'side', tool: 'none', props: [line([96, 82], [128, 82], 5), line([118, 82], [118, FLOOR], 4)], floor: null,
    from: { anchor: 'wrist', at: [112, 80], t: 12, th: 10, sh: -55, ua: 0, fa: 0 },
    to: { anchor: 'wrist', at: [112, 80], t: 28, th: 10, sh: -55, ua: -112, fa: 32 } },
  'fly': { label: 'Aberturas', view: 'front', tool: 'auto',
    from: { a: 90, fa: 96, yaw: 0, at: [100, 92] }, to: { a: 90, fa: 90, yaw: 100, at: [100, 92] } },
  'fly-cable-high': { label: 'Cruzamento de cabos', view: 'front', tool: 'handle', cable: [0, 0],
    from: { a: 115, fa: 112, yaw: 5, at: [100, 92] }, to: { a: 50, fa: 40, yaw: 100, at: [100, 92] } },
  'fly-cable-low': { label: 'Cruzamento de baixo para cima', view: 'front', tool: 'handle', cable: [0, 1],
    from: { a: 35, yaw: 10, at: [100, 92] }, to: { a: 125, yaw: 100, at: [100, 92] } },
  'rear-fly': { label: 'Aberturas invertidas', view: 'front', tool: 'auto',
    from: { a: 90, yaw: 100, at: [100, 92] }, to: { a: 90, yaw: 0, at: [100, 92] } },
  'face-pull': { label: 'Face pull', view: 'front', tool: 'handle',
    from: { a: 95, fa: 95, yaw: 92, at: [100, 92] }, to: { a: 95, fa: 178, yaw: 0, at: [100, 92] } },
  'ohp': { label: 'Press acima da cabeça', view: 'side',
    from: { ...STAND, ua: 18, fa: 172 }, to: { ...STAND, ua: 178, fa: 180 } },
  'ohp-seated': { label: 'Press sentado', view: 'side', props: [...SEAT, BACKREST(-6)],
    from: { ...SEATED, t: -6, ua: 18, fa: 172 }, to: { ...SEATED, t: -6, ua: 176, fa: 178 } },
  'lateral': { label: 'Elevações laterais', view: 'front', cable: [1, 1],
    from: { a: 12, fa: 14, at: [100, 92] }, to: { a: 88, fa: 92, at: [100, 92] } },
  'front-raise': { label: 'Elevações frontais', view: 'side',
    from: { ...STAND, ua: 4, fa: 6 }, to: { ...STAND, ua: 92, fa: 94 } },
  'y-raise': { label: 'Elevação em Y', view: 'front', cable: [1, 1],
    from: { a: 20, yaw: 35, at: [100, 92] }, to: { a: 150, yaw: 35, at: [100, 92] } },
  'shrug': { label: 'Encolhimentos', view: 'front',
    from: { a: 4, at: [100, 92], shrug: 0 }, to: { a: 4, at: [100, 92], shrug: -9 } },
  'pushdown': { label: 'Extensão de tríceps no cabo', view: 'side', tool: 'handle', cable: [128, -28], props: [line([128, -34], [128, FLOOR], 5)],
    from: { ...STAND, t: 10, ua: -4, fa: 135 }, to: { ...STAND, t: 10, ua: -4, fa: 2 } },
  'overhead-ext': { label: 'Extensão acima da cabeça', view: 'side', cable: [30, 132],
    from: { ...STAND, t: 6, ua: 168, fa: -10 }, to: { ...STAND, t: 6, ua: 172, fa: 176 } },
  'skull': { label: 'Extensão deitado', view: 'side', props: BENCH,
    from: { ...LYING, ua: 160, fa: 62 }, to: { ...LYING, ua: 165, fa: 168 } },
  'kickback': { label: 'Kickback de tríceps', view: 'side',
    from: { ...STAND, t: 72, th: 22, sh: -14, ua: -88, fa: 0 }, to: { ...STAND, t: 72, th: 22, sh: -14, ua: -88, fa: -90 } },
  'curl': { label: 'Curl', view: 'side', cable: [150, 144],
    from: { ...STAND, ua: 0, fa: 2 }, to: { ...STAND, ua: -6, fa: 148 } },
  'curl-bayesian': { label: 'Curl bayesian', view: 'side', tool: 'handle', cable: [36, 140],
    from: { ...STAND, t: 6, ua: -32, fa: -30 }, to: { ...STAND, t: 6, ua: -32, fa: 112 } },
  'curl-preacher': { label: 'Curl no banco Scott', view: 'side', props: [...SEAT, line([118, 86], [138, 116], 7)],
    from: { ...SEATED, t: 14, ua: 38, fa: 42 }, to: { ...SEATED, t: 14, ua: 38, fa: 160 } },
  'curl-incline': { label: 'Curl inclinado', view: 'side', props: [...SEAT, BACKREST(-34)],
    from: { ...SEATED, t: -34, ua: -14, fa: -12 }, to: { ...SEATED, t: -34, ua: -14, fa: 132 } },
  'curl-concentration': { label: 'Curl concentrado', view: 'side', props: SEAT,
    from: { ...SEATED, t: 48, ua: 12, fa: 14 }, to: { ...SEATED, t: 48, ua: 12, fa: 150 } },
  'curl-spider': { label: 'Curl aranha', view: 'side', props: pad([70, 112], 46, 60, -6),
    from: { anchor: 'hip', at: [70, 112], t: 46, th: -8, sh: -10, ua: 0, fa: 2 }, to: { anchor: 'hip', at: [70, 112], t: 46, th: -8, sh: -10, ua: 0, fa: 140 } },
  'wrist-curl': { label: 'Curl de punho', view: 'side', props: [...SEAT, line([116, 104], [150, 104], 6)],
    from: { ...SEATED, t: 30, hand: [140, 98], eb: 1, ua: 0, fa: 0, hd: 30 }, to: { ...SEATED, t: 30, hand: [140, 98], eb: 1, ua: 0, fa: 0, hd: 150 } },
  'pulldown': { label: 'Puxada', view: 'side', tool: 'handle', cable: [104, -40], props: [...SEAT, line([116, 96], [128, 96], 6)],
    from: { ...SEATED, t: -12, ua: 172, fa: 174 }, to: { ...SEATED, t: -12, ua: -22, fa: 165 } },
  'pullup': { label: 'Elevações', view: 'side', tool: 'none', props: PULLBAR(-4), floor: null,
    from: { anchor: 'wrist', at: [104, -2], t: 0, th: 6, sh: -30, ua: 178, fa: 178 }, to: { anchor: 'wrist', at: [104, -2], t: -10, th: 14, sh: -30, ua: -18, fa: 168 } },
  'row-bent': { label: 'Remada inclinada', view: 'side',
    from: { ...STAND, t: 66, th: 26, sh: -14, ua: 0, fa: 0 }, to: { ...STAND, t: 66, th: 26, sh: -14, ua: -66, fa: 6 } },
  'row-seated': { label: 'Remada sentada', view: 'side', tool: 'handle', cable: [192, 112], props: [line([60, 115], [108, 115]), line([84, 115], [84, FLOOR], 4), line([148, 84], [152, FLOOR], 6)],
    from: { anchor: 'hip', at: [86, 108], t: 14, th: 78, sh: 96, foot: [146, 108], kb: 1, ua: 86, fa: 88 },
    to: { anchor: 'hip', at: [86, 108], t: -6, th: 78, sh: 96, foot: [146, 108], kb: 1, ua: -46, fa: 86 } },
  'row-chest': { label: 'Remada com peito apoiado', view: 'side', props: [...SEAT, line([128, 60], [124, 112], 7)],
    from: { ...SEATED, t: 6, ua: 86, fa: 88 }, to: { ...SEATED, t: 6, ua: -46, fa: 86 } },
  'row-inverted': { label: 'Remada invertida', view: 'side', tool: 'none', props: [line([138, 86], [170, 86], 5), line([164, 86], [164, FLOOR], 4)],
    from: { anchor: 'ankle', at: [28, 146], t: 84, th: -84, sh: -84, ft: 174, ua: 0, fa: 0, hand: [150, 88], eb: -1 },
    to: { anchor: 'ankle', at: [28, 146], t: 68, th: -68, sh: -68, ft: 158, ua: 0, fa: 0, hand: [150, 88], eb: -1 } },
  'pullover-lying': { label: 'Pullover', view: 'side', props: BENCH,
    from: { ...LYING, ua: 76, fa: 82 }, to: { ...LYING, ua: 180, fa: 182 } },
  'pullover-cable': { label: 'Pullover no cabo', view: 'side', tool: 'handle', cable: [178, -36],
    from: { ...STAND, t: 28, th: 14, sh: -8, ua: 158, fa: 160 }, to: { ...STAND, t: 28, th: 14, sh: -8, ua: 8, fa: 10 } },
  'hinge': { label: 'Peso morto romeno', view: 'side',
    from: { ...STAND, ua: 0, fa: 0 }, to: { ...STAND, t: 78, th: 24, sh: -8, ua: 0, fa: 0 } },
  'deadlift': { label: 'Peso morto', view: 'side',
    from: { ...STAND, t: 56, th: 72, sh: -26, ua: 0, fa: 0 }, to: { ...STAND, ua: 0, fa: 0 } },
  'rackpull': { label: 'Rack pull', view: 'side', props: [line([130, 100], [130, FLOOR], 5)],
    from: { ...STAND, t: 38, th: 32, sh: -12, ua: 0, fa: 0 }, to: { ...STAND, ua: 0, fa: 0 } },
  'good-morning': { label: 'Good morning', view: 'side',
    from: { ...STAND, rel: true, ua: -46, fa: 146 }, to: { ...STAND, t: 76, th: 16, sh: -6, rel: true, ua: -46, fa: 146 } },
  'back-ext': { label: 'Hiperextensão', view: 'side', tool: 'none', props: [line([90, 80], [108, 80], 9), line([99, 80], [74, FLOOR], 5), line([30, 116], [42, 126], 6)],
    from: { anchor: 'hip', at: [100, 72], t: 148, th: -50, sh: -50, rel: true, ua: 200, fa: 330 },
    to: { anchor: 'hip', at: [100, 72], t: 46, th: -50, sh: -50, rel: true, ua: 200, fa: 330 } },
  'nordic': { label: 'Nordic curl', view: 'side', tool: 'none', props: [line([30, 147], [104, 147], 5)],
    from: { anchor: 'knee', at: [96, 140], t: 0, th: 0, sh: -90, ft: 180, rel: true, ua: 30, fa: 150 },
    to: { anchor: 'knee', at: [96, 140], t: 66, th: -66, sh: -90, ft: 180, rel: true, ua: 30, fa: 150 } },
  'hip-thrust': { label: 'Hip thrust', view: 'side', tool: 'hipbar', props: [line([28, 104], [70, 104]), line([40, 104], [40, FLOOR], 4)],
    from: { anchor: 'shoulder', at: [70, 98], t: -44, th: 0, sh: 0, foot: [146, 146], kb: 1, hand: 'hip', eb: 1, ua: 0, fa: 0 },
    to: { anchor: 'shoulder', at: [70, 98], t: -90, th: 0, sh: 0, foot: [146, 146], kb: 1, hand: 'hip', eb: 1, ua: 0, fa: 0 } },
  'bridge': { label: 'Ponte de glúteos', view: 'side', tool: 'none',
    from: { anchor: 'shoulder', at: [50, 140], t: -96, th: 0, sh: 0, foot: [140, 146], kb: 1, ua: 0, fa: 0, hand: [58, 147], eb: 1 },
    to: { anchor: 'shoulder', at: [50, 140], t: -118, th: 0, sh: 0, foot: [140, 146], kb: 1, ua: 0, fa: 0, hand: [58, 147], eb: 1 } },
  'glute-kickback': { label: 'Coice de glúteo', view: 'side', tool: 'none', cable: [150, 146],
    from: { anchor: 'ankle2', at: [100, 146], t: 18, th: 4, sh: 0, th2: 0, sh2: 0, ua: 60, fa: 70 },
    to: { anchor: 'ankle2', at: [100, 146], t: 18, th: -42, sh: -36, th2: 0, sh2: 0, ua: 60, fa: 70 } },
  'squat': { label: 'Agachamento', view: 'side',
    from: { ...STAND, t: 6, rel: true, ua: -46, fa: 146 }, to: { ...STAND, t: 40, th: 86, sh: -38, rel: true, ua: -46, fa: 146 } },
  'squat-front': { label: 'Agachamento frontal', view: 'side',
    from: { ...STAND, t: 2, ua: 18, fa: 168 }, to: { ...STAND, t: 22, th: 88, sh: -44, ua: 26, fa: 172 } },
  'squat-machine': { label: 'Agachamento na máquina', view: 'side', tool: 'none', props: [line([38, 40], [64, 146], 7)],
    from: { anchor: 'ankle', at: [100, 146], t: -14, th: -8, sh: 6, ua: -10, fa: 120 }, to: { anchor: 'ankle', at: [100, 146], t: -14, th: 76, sh: -50, ua: -10, fa: 120 } },
  'leg-press': { label: 'Leg press', view: 'side', tool: 'platform', props: [line([26, 70], [80, 124]), line([36, 128], [100, 128], 8)],
    from: { anchor: 'hip', at: [70, 110], t: -48, th: 0, sh: 0, foot: [124, 54], kb: -1, ua: 60, fa: 90 },
    to: { anchor: 'hip', at: [70, 110], t: -48, th: 0, sh: 0, foot: [98, 74], kb: -1, ua: 60, fa: 90 } },
  'leg-ext': { label: 'Extensão de pernas', view: 'side', tool: 'none', props: [...SEAT, BACKREST(-10)],
    from: { anchor: 'hip', at: [90, 108], t: -10, th: 90, sh: 6, ua: 10, fa: 40 }, to: { anchor: 'hip', at: [90, 108], t: -10, th: 90, sh: 86, ua: 10, fa: 40 } },
  'leg-curl-seated': { label: 'Curl femoral sentado', view: 'side', tool: 'none', props: [...SEAT, BACKREST(-14)],
    from: { anchor: 'hip', at: [90, 108], t: -14, th: 90, sh: 84, ua: 10, fa: 40 }, to: { anchor: 'hip', at: [90, 108], t: -14, th: 90, sh: -12, ua: 10, fa: 40 } },
  'leg-curl-lying': { label: 'Curl femoral deitado', view: 'side', tool: 'none', props: BENCH,
    from: { anchor: 'hip', at: [84, 106], t: 90, th: -90, sh: -90, ft: -90, ua: 30, fa: 90 }, to: { anchor: 'hip', at: [84, 106], t: 90, th: -90, sh: -205, ft: -180, ua: 30, fa: 90 } },
  'leg-curl-standing': { label: 'Curl femoral em pé', view: 'side', tool: 'none',
    from: { anchor: 'ankle2', at: [100, 146], t: 10, th: 4, sh: 0, th2: 0, sh2: 0, ua: 50, fa: 80 }, to: { anchor: 'ankle2', at: [100, 146], t: 10, th: 4, sh: -110, th2: 0, sh2: 0, ua: 50, fa: 80 } },
  'lunge': { label: 'Afundos', view: 'side',
    from: { anchor: 'hip', at: [96, 72], t: 4, th: 0, sh: 0, foot: [132, 146], foot2: [62, 146], ua: 0, fa: 0 },
    to: { anchor: 'hip', at: [96, 104], t: 4, th: 0, sh: 0, foot: [132, 146], foot2: [62, 146], ua: 0, fa: 0 } },
  'split-squat': { label: 'Agachamento búlgaro', view: 'side', props: [line([30, 118], [66, 118]), line([46, 118], [46, FLOOR], 4)],
    from: { anchor: 'hip', at: [96, 72], t: 8, th: 0, sh: 0, foot: [134, 146], foot2: [52, 112], ua: 0, fa: 0 },
    to: { anchor: 'hip', at: [92, 102], t: 14, th: 0, sh: 0, foot: [134, 146], foot2: [52, 112], ua: 0, fa: 0 } },
  'step-up': { label: 'Step-up', view: 'side', props: [line([112, 121], [168, 121], 8), line([116, 121], [116, FLOOR], 5), line([164, 121], [164, FLOOR], 5)],
    from: { anchor: 'hip', at: [100, 74], t: 12, th: 0, sh: 0, foot: [136, 118], foot2: [72, 146], ua: 0, fa: 0 },
    to: { anchor: 'hip', at: [130, 44], t: 2, th: 0, sh: 0, foot: [136, 118], foot2: [120, 100], ua: 0, fa: 0 } },
  'sissy': { label: 'Sissy squat', view: 'side', tool: 'none',
    from: { ...STAND, ua: 60, fa: 80 }, to: { ...STAND, t: -42, th: 42, sh: -68, ua: 60, fa: 80 } },
  'calf': { label: 'Elevação de gémeos', view: 'side', props: [line([96, 148], [140, 148], 5)],
    from: { anchor: 'toe', at: [114, 145], t: 0, th: 0, sh: 0, ft: 98, ua: 0, fa: 0 }, to: { anchor: 'toe', at: [114, 145], t: 0, th: 0, sh: 0, ft: 50, ua: 0, fa: 0 } },
  'calf-seated': { label: 'Gémeos sentado', view: 'side', tool: 'none', props: SEAT,
    from: { anchor: 'toe', at: [140, 145], t: 0, th: 90, sh: 0, ft: 98, ua: 10, fa: 70 }, to: { anchor: 'toe', at: [140, 145], t: 0, th: 90, sh: 0, ft: 52, ua: 10, fa: 70 } },
  'abduction': { label: 'Abdução de anca', view: 'front', tool: 'none',
    from: { a: 10, fa: 20, l: 4, seated: true, at: [100, 96] }, to: { a: 10, fa: 20, l: 34, seated: true, at: [100, 96] } },
  'adduction': { label: 'Adução de anca', view: 'front', tool: 'none',
    from: { a: 10, fa: 20, l: 36, seated: true, at: [100, 96] }, to: { a: 10, fa: 20, l: 4, seated: true, at: [100, 96] } },
  'crunch-kneel': { label: 'Crunch no cabo', view: 'side', tool: 'handle', cable: [126, -50],
    from: { anchor: 'knee', at: [100, 140], t: 8, th: 0, sh: -90, ft: 180, rel: true, ua: 168, fa: 18 },
    to: { anchor: 'knee', at: [100, 140], t: 72, th: -12, sh: -90, ft: 180, rel: true, ua: 168, fa: 18 } },
  'crunch-seated': { label: 'Crunch na máquina', view: 'side', tool: 'handle', props: SEAT,
    from: { ...SEATED, t: -4, rel: true, ua: 168, fa: 18 }, to: { ...SEATED, t: 48, rel: true, ua: 168, fa: 18 } },
  'crunch-decline': { label: 'Abdominal declinado', view: 'side', tool: 'none', props: [line([38, 92], [150, 120]), line([52, 96], [52, FLOOR], 4), line([136, 117], [136, FLOOR], 4)],
    from: { anchor: 'hip', at: [70, 88], t: 104, th: 0, sh: 0, foot: [38, 80], kb: 1, rel: true, ua: 150, fa: 30 },
    to: { anchor: 'hip', at: [70, 88], t: 28, th: 0, sh: 0, foot: [38, 80], kb: 1, rel: true, ua: 150, fa: 30 } },
  'leg-raise': { label: 'Elevação de pernas', view: 'side', tool: 'none', props: PULLBAR(-4), floor: null,
    from: { anchor: 'wrist', at: [100, -2], t: 0, th: 2, sh: 2, ua: 180, fa: 180 }, to: { anchor: 'wrist', at: [100, -2], t: -8, th: 96, sh: 96, ua: 178, fa: 178 } },
  'knee-raise': { label: 'Elevação de joelhos', view: 'side', tool: 'none', props: PULLBAR(-4), floor: null,
    from: { anchor: 'wrist', at: [100, -2], t: 0, th: 2, sh: 2, ua: 180, fa: 180 }, to: { anchor: 'wrist', at: [100, -2], t: -10, th: 104, sh: 4, ua: 178, fa: 178 } },
  'plank': { label: 'Prancha', view: 'side', tool: 'none',
    from: { anchor: 'elbow', at: [148, 146], t: 77, th: -77, sh: -77, ft: 150, ua: 0, fa: 90 }, to: { anchor: 'elbow', at: [148, 146], t: 75, th: -75, sh: -75, ft: 150, ua: 0, fa: 90 } },
  'rollout': { label: 'Roda abdominal', view: 'side', tool: 'wheel',
    from: { anchor: 'knee', at: [62, 142], t: 52, th: -10, sh: -90, ft: 180, ua: 0, fa: 0, hand: [112, 136], eb: 1 },
    to: { anchor: 'knee', at: [62, 142], t: 80, th: -50, sh: -90, ft: 180, ua: 0, fa: 0, hand: [176, 136], eb: 1 } },
  'carry': { label: 'Marcha com carga', view: 'side',
    from: { anchor: 'hip', at: [100, 70], t: 0, th: 18, sh: 4, th2: -16, sh2: -24, ft: 96, ua: 0, fa: 0 },
    to: { anchor: 'hip', at: [100, 70], t: 0, th: -16, sh: -24, th2: 18, sh2: 4, ft: 96, ua: 0, fa: 0 } },
  'pallof': { label: 'Pallof press', view: 'side', tool: 'handle',
    from: { ...STAND, ua: 12, fa: 100 }, to: { ...STAND, ua: 88, fa: 90 } },
  'chop': { label: 'Lenhador', view: 'side', tool: 'handle', cable: [170, -40],
    from: { ...STAND, t: 4, ua: 160, fa: 162 }, to: { ...STAND, t: 14, th: 10, sh: -6, ua: 20, fa: 22 } }
};

/** Padrão de cada exercício da biblioteca. */
const BY_EXERCISE: Record<string, string> = {
  'supino-barra': 'press-flat', 'supino-plano-halteres': 'press-flat', 'supino-pega-fechada': 'press-flat',
  'supino-inclinado-halteres': 'press-incline', 'supino-inclinado-barra': 'press-incline', 'supino-inclinado-smith': 'press-incline',
  'supino-declinado': 'press-decline', 'supino-maquina': 'press-machine', 'supino-inclinado-maquina': 'press-machine',
  'peck-deck': 'fly', 'aberturas-halteres': 'fly', 'cruzamento-cabos': 'fly-cable-high', 'cruzamento-baixo': 'fly-cable-low',
  'dips': 'dips', 'dips-banco': 'dips', 'flexoes': 'pushup', 'pullover-halter': 'pullover-lying',
  'press-militar': 'ohp', 'press-ombros-halteres': 'ohp-seated', 'press-arnold': 'ohp-seated', 'press-ombros-maquina': 'ohp-seated', 'press-smith': 'ohp-seated',
  'elevacoes-laterais': 'lateral', 'elevacoes-laterais-cabo': 'lateral', 'elevacoes-laterais-maquina': 'lateral',
  'elevacoes-frontais': 'front-raise', 'y-raise': 'y-raise', 'reverse-peck-deck': 'rear-fly', 'aberturas-invertidas': 'rear-fly', 'face-pull': 'face-pull',
  'triceps-corda': 'pushdown', 'triceps-barra': 'pushdown', 'triceps-unilateral-cabo': 'pushdown',
  'triceps-overhead': 'overhead-ext', 'extensao-overhead-halter': 'overhead-ext', 'skullcrusher': 'skull', 'kickback': 'kickback',
  'elevacoes': 'pullup', 'elevacoes-supinadas': 'pullup', 'puxada-frente': 'pulldown', 'puxada-pega-neutra': 'pulldown', 'puxada-unilateral': 'pulldown',
  'remada-barra': 'row-bent', 'remada-halter': 'row-bent', 'remada-t': 'row-bent', 'remada-pendlay': 'row-bent',
  'remada-sentada': 'row-seated', 'remada-cabo-unilateral': 'row-seated', 'remada-peito-apoiado': 'row-chest', 'remada-maquina': 'row-chest',
  'remada-invertida': 'row-inverted', 'pullover-cabo': 'pullover-cable',
  'peso-morto': 'deadlift', 'rack-pull': 'rackpull', 'rdl': 'hinge', 'rdl-halteres': 'hinge', 'good-morning': 'good-morning',
  'hiperextensoes': 'back-ext', 'nordic': 'nordic', 'encolhimentos': 'shrug', 'encolhimentos-barra': 'shrug',
  'curl-barra': 'curl', 'curl-ez': 'curl', 'curl-halteres': 'curl', 'curl-martelo': 'curl', 'curl-cabo': 'curl',
  'curl-inclinado': 'curl-incline', 'curl-scott': 'curl-preacher', 'curl-maquina': 'curl-preacher', 'curl-concentrado': 'curl-concentration',
  'curl-aranha': 'curl-spider', 'curl-bayesian': 'curl-bayesian', 'curl-pulso': 'wrist-curl', 'curl-pulso-invertido': 'wrist-curl',
  'agachamento': 'squat', 'agachamento-smith': 'squat', 'agachamento-frontal': 'squat-front', 'agachamento-goblet': 'squat-front',
  'hack-squat': 'squat-machine', 'pendulum-squat': 'squat-machine', 'belt-squat': 'squat-machine', 'leg-press': 'leg-press',
  'extensao-pernas': 'leg-ext', 'bulgaro': 'split-squat', 'afundos': 'lunge', 'step-up': 'step-up', 'sissy-squat': 'sissy',
  'curl-femoral-sentado': 'leg-curl-seated', 'curl-femoral-deitado': 'leg-curl-lying', 'curl-femoral-pe': 'leg-curl-standing',
  'hip-thrust': 'hip-thrust', 'hip-thrust-maquina': 'hip-thrust', 'ponte-gluteo': 'bridge', 'kickback-cabo': 'glute-kickback',
  'abducao': 'abduction', 'adutores': 'adduction',
  'gemeos-pe': 'calf', 'gemeos-smith': 'calf', 'gemeos-unilateral': 'calf', 'gemeos-leg-press': 'calf', 'gemeos-sentado': 'calf-seated',
  'crunch-cabo': 'crunch-kneel', 'crunch-maquina': 'crunch-seated', 'abdominal-declinado': 'crunch-decline',
  'elevacao-pernas': 'leg-raise', 'elevacao-joelhos': 'knee-raise', 'prancha': 'plank', 'roda-abdominal': 'rollout',
  'pallof-press': 'pallof', 'lenhador-cabo': 'chop', 'farmers-walk': 'carry'
};

/** Padrão genérico por grupo muscular, para exercícios criados pelo utilizador. */
const BY_MUSCLE: Partial<Record<Muscle, string>> = {
  Peito: 'press-flat', Costas: 'row-seated', Ombros: 'ohp', Bíceps: 'curl', Tríceps: 'pushdown', Antebraço: 'wrist-curl',
  Quadríceps: 'squat', Isquiotibiais: 'hinge', Glúteos: 'hip-thrust', Gémeos: 'calf', Abdominais: 'crunch-kneel', Trapézio: 'shrug'
};

export const MOTION_OPTIONS = Object.entries(MOTIONS).map(([id, m]) => ({ id, label: m.label })).sort((a, b) => a.label.localeCompare(b.label, 'pt'));

/** Escolhe a animação: a escolhida pelo utilizador, a do exercício da biblioteca ou a genérica do músculo. */
export function motionIdFor(ex: { id: string; muscle: Muscle; motion?: string }): { id: string; generic: boolean } | null {
  if (ex.motion && MOTIONS[ex.motion]) return { id: ex.motion, generic: false };
  if (BY_EXERCISE[ex.id]) return { id: BY_EXERCISE[ex.id], generic: false };
  const g = BY_MUSCLE[ex.muscle];
  return g ? { id: g, generic: true } : null;
}

export const LIBRARY_MOTIONS = BY_EXERCISE;

export function toolFor(m: Motion, equipment: Equipment): Exclude<Tool, 'auto'> {
  if (m.tool && m.tool !== 'auto') return m.tool;
  switch (equipment) {
    case 'Barra': case 'Smith': return 'bar';
    case 'Halteres': return 'db';
    case 'Cabo': case 'Máquina': return 'handle';
    default: return 'none';
  }
}

// ---------------------------------------------------------------- desenho

export type Part = 'torso' | 'ua' | 'fa' | 'th' | 'sh' | 'delt' | 'glute';
export type Shape =
  | { k: 'line'; a: Pt; b: Pt; w: number; c: 'body' | 'far' | 'prop' | 'tool' | 'cable' | 'hi' | 'hi2' }
  | { k: 'circle'; c: Pt; r: number; f: 'body' | 'far' | 'prop' | 'tool' | 'hi' | 'hi2' | 'plate' };

const PART_OF: Partial<Record<Muscle, Part>> = {
  Peito: 'torso', Costas: 'torso', Abdominais: 'torso', Trapézio: 'torso', Ombros: 'delt', Bíceps: 'ua', Tríceps: 'ua',
  Antebraço: 'fa', Quadríceps: 'th', Isquiotibiais: 'th', Glúteos: 'glute', Gémeos: 'sh'
};

export function highlightParts(primary: Muscle, secondary: Muscle[]): Map<Part, 'hi' | 'hi2'> {
  const m = new Map<Part, 'hi' | 'hi2'>();
  for (const s of secondary) { const p = PART_OF[s]; if (p) m.set(p, 'hi2'); }
  const p = PART_OF[primary]; if (p) m.set(p, 'hi');
  return m;
}

export interface DrawOpts { tool: Exclude<Tool, 'auto'>; cable: boolean; hi: Map<Part, 'hi' | 'hi2'> }

/** Converte um fotograma em formas simples (linhas e círculos) para desenhar em SVG. */
export function draw(m: Motion, f: Frame, o: DrawOpts): Shape[] {
  const out: Shape[] = [];
  const col = (p: Part, base: 'body' | 'far' = 'body') => o.hi.get(p) ?? base;
  for (const p of m.props ?? []) out.push(p.k === 'line' ? { k: 'line', a: p.a, b: p.b, w: p.w ?? 7, c: 'prop' } : { k: 'circle', c: p.c, r: p.r, f: 'prop' });

  if (f.view === 'side') {
    if (o.cable && m.cable) out.push({ k: 'line', a: m.cable, b: f.wrist, w: 1.5, c: 'cable' });
    // perna afastada (só quando difere da próxima)
    if (f.split) {
      out.push({ k: 'line', a: f.hip, b: f.knee2, w: 12, c: o.hi.has('th') ? 'hi2' : 'far' });
      out.push({ k: 'line', a: f.knee2, b: f.ankle2, w: 9, c: o.hi.has('sh') ? 'hi2' : 'far' });
      out.push({ k: 'line', a: f.ankle2, b: f.toe2, w: 6, c: 'far' });
    }
    out.push({ k: 'line', a: f.hip, b: f.knee, w: 13, c: col('th') });
    out.push({ k: 'line', a: f.knee, b: f.ankle, w: 10, c: col('sh') });
    out.push({ k: 'line', a: f.ankle, b: f.toe, w: 6, c: 'body' });
    out.push({ k: 'line', a: f.hip, b: f.shoulder, w: 16, c: col('torso') });
    if (o.hi.has('glute')) out.push({ k: 'circle', c: f.hip, r: 8.5, f: o.hi.get('glute')! });
    out.push({ k: 'line', a: f.shoulder, b: f.head, w: 6, c: 'body' });
    out.push({ k: 'circle', c: f.head, r: SEG.head, f: 'body' });
    if (o.tool === 'platform') {
      out.push({ k: 'line', a: add(f.ankle, [-14, -14]), b: add(f.ankle, [14, 14]), w: 6, c: 'tool' });
    }
    out.push({ k: 'line', a: f.shoulder, b: f.elbow, w: 9, c: col('ua') });
    out.push({ k: 'line', a: f.elbow, b: f.wrist, w: 8, c: col('fa') });
    out.push({ k: 'line', a: f.wrist, b: f.handTip, w: 6, c: col('fa') });
    if (o.hi.has('delt')) out.push({ k: 'circle', c: f.shoulder, r: 7.5, f: o.hi.get('delt')! });
    const h = f.wrist;
    if (o.tool === 'bar') { out.push({ k: 'circle', c: h, r: 13, f: 'plate' }); out.push({ k: 'circle', c: h, r: 3, f: 'tool' }); }
    else if (o.tool === 'db') { out.push({ k: 'circle', c: h, r: 6.5, f: 'plate' }); }
    else if (o.tool === 'handle') out.push({ k: 'line', a: add(h, [-4, -3]), b: add(h, [4, 3]), w: 5, c: 'tool' });
    else if (o.tool === 'wheel') out.push({ k: 'circle', c: add(h, [0, 3]), r: 7, f: 'plate' });
    else if (o.tool === 'hipbar') { out.push({ k: 'circle', c: add(f.hip, [3, -12]), r: 13, f: 'plate' }); }
  } else {
    const [L, R] = [0, 1] as const;
    if (o.cable && m.cable) {
      for (const i of [L, R]) {
        const x = (m.cable[0] === 0 ? (i === L ? 30 : 170) : (i === L ? 170 : 30));
        const y = m.cable[1] === 0 ? -30 : 150;
        out.push({ k: 'line', a: [x, y], b: f.wr[i], w: 1.5, c: 'cable' });
      }
    }
    for (const i of [L, R]) {
      out.push({ k: 'line', a: f.hip[i], b: f.kn[i], w: 12, c: col('th') });
      out.push({ k: 'line', a: f.kn[i], b: f.an[i], w: 9, c: col('sh') });
    }
    out.push({ k: 'line', a: f.pelvis, b: [f.pelvis[0], (f.sh[0][1] + 4)], w: 26, c: col('torso') });
    out.push({ k: 'line', a: f.sh[L], b: f.sh[R], w: 10, c: col('torso') });
    if (o.hi.has('glute')) for (const i of [L, R]) out.push({ k: 'circle', c: f.hip[i], r: 7, f: o.hi.get('glute')! });
    out.push({ k: 'line', a: [f.neck[0], f.sh[0][1]], b: f.neck, w: 6, c: 'body' });
    out.push({ k: 'circle', c: f.head, r: SEG.head, f: 'body' });
    for (const i of [L, R]) {
      out.push({ k: 'line', a: f.sh[i], b: f.el[i], w: 9, c: col('ua') });
      out.push({ k: 'line', a: f.el[i], b: f.wr[i], w: 8, c: col('fa') });
      if (o.hi.has('delt')) out.push({ k: 'circle', c: f.sh[i], r: 7, f: o.hi.get('delt')! });
    }
    if (o.tool === 'bar') {
      out.push({ k: 'line', a: add(f.wr[L], [-16, 0]), b: add(f.wr[R], [16, 0]), w: 3, c: 'tool' });
      out.push({ k: 'line', a: add(f.wr[L], [-14, -11]), b: add(f.wr[L], [-14, 11]), w: 5, c: 'tool' });
      out.push({ k: 'line', a: add(f.wr[R], [14, -11]), b: add(f.wr[R], [14, 11]), w: 5, c: 'tool' });
    } else if (o.tool === 'db') {
      for (const i of [L, R]) out.push({ k: 'circle', c: f.wr[i], r: 5.5, f: 'plate' });
    } else if (o.tool === 'handle') {
      for (const i of [L, R]) out.push({ k: 'circle', c: f.wr[i], r: 3.5, f: 'tool' });
    }
  }
  return out;
}

/** Caixa que contém todas as posições do movimento (para o viewBox não "saltar"). */
export function bounds(m: Motion, o: DrawOpts): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (p: Pt, r = 0) => { x0 = Math.min(x0, p[0] - r); y0 = Math.min(y0, p[1] - r); x1 = Math.max(x1, p[0] + r); y1 = Math.max(y1, p[1] + r); };
  for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    for (const s of draw(m, frameAt(m, k), { ...o, cable: false })) {
      if (s.k === 'line') { grow(s.a, s.w / 2); grow(s.b, s.w / 2); } else grow(s.c, s.r);
    }
  }
  const floor = floorY(m);
  if (floor !== null) grow([x0, floor + 2]);
  return [x0, y0, x1, y1];
}

export function floorY(m: Motion): number | null {
  if (m.floor === null) return null;
  if (m.floor !== undefined) return m.floor;
  if (m.view === 'front') { const f = solveFront(m.from); return Math.max(f.an[0][1], f.an[1][1]) + 4; }
  return FLOOR;
}
