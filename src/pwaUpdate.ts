/**
 * Atualização da app (service worker) sem recarregar a meio de um treino.
 * Quando há versão nova, aplica-a logo se o utilizador não estiver no ecrã de treino;
 * se estiver, espera até sair dele. O treino em si está sempre gravado na BD, mas recarregar
 * a meio perderia o que está nos steppers e as notas por gravar.
 */
export const inWorkout = (hash: string) => /^#\/treino\/./.test(hash);

export function setupUpdates(register: (o: { immediate: boolean; onNeedRefresh: () => void }) => (reload?: boolean) => Promise<void>) {
  let pending = false;
  let apply: ((reload?: boolean) => Promise<void>) | null = null;
  const tryApply = () => { if (pending && apply && !inWorkout(location.hash)) { pending = false; void apply(true); } };
  apply = register({ immediate: true, onNeedRefresh: () => { pending = true; tryApply(); } });
  window.addEventListener('hashchange', tryApply);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && tryApply());
}
