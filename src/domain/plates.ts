/** Discos por lado para chegar a uma carga total com barra. Greedy com discos padrão de ginásio. */
export const DEFAULT_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export interface PlateResult { perSide: number[]; achieved: number; remainder: number }

export function platesFor(total: number, bar = 20, plates = DEFAULT_PLATES): PlateResult {
  if (!Number.isFinite(total) || total <= bar) return { perSide: [], achieved: Math.max(bar, 0), remainder: Math.max(0, total - bar) };
  let side = (total - bar) / 2;
  const perSide: number[] = [];
  for (const p of [...plates].sort((a, b) => b - a)) {
    while (side + 1e-9 >= p) { perSide.push(p); side -= p; }
  }
  const achieved = bar + perSide.reduce((a, b) => a + b, 0) * 2;
  return { perSide, achieved, remainder: Number((total - achieved).toFixed(2)) };
}
