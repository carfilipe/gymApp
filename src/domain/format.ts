export const fmtNum = (n: number, d = 1) =>
  Number(n.toFixed(d)).toLocaleString('pt-PT', { maximumFractionDigits: d });
export const fmtKg = (n: number) => `${fmtNum(n, 2)} kg`;
export const fmtClock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? h + ':' : ''}${mm}:${String(r).padStart(2, '0')}`;
};
export const fmtDate = (t: number) =>
  new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' });
export const fmtDateLong = (t: number) =>
  new Date(t).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * Lê um número escrito à portuguesa ("82,5") ou com ponto. Devolve null se estiver incompleto
 * ou inválido (vazio, "-", texto, abaixo do mínimo). Arredonda às casas decimais pedidas.
 */
export function parseNumber(text: string, decimals = 2, min = 0): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^-?\d*\.?\d*$/.test(t) || !/\d/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < min) return null;
  return Number(n.toFixed(decimals));
}
