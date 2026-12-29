import { useEffect, useState } from 'react';

/**
 * Hora atual, atualizada a cada `ms` enquanto `enabled` e a página estiver visível.
 * Em segundo plano (ecrã bloqueado, outra app) o intervalo pára; ao voltar atualiza logo.
 * Os temporizadores usam timestamps, por isso não perdem precisão com as pausas.
 */
export function useNow(ms: number, enabled = true): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!enabled) return;
    let id: number | undefined;
    const start = () => { if (id == null && document.visibilityState !== 'hidden') { setNow(Date.now()); id = window.setInterval(() => setNow(Date.now()), ms); } };
    const stop = () => { if (id != null) { clearInterval(id); id = undefined; } };
    const vis = () => (document.visibilityState === 'hidden' ? stop() : start());
    start();
    document.addEventListener('visibilitychange', vis);
    return () => { stop(); document.removeEventListener('visibilitychange', vis); };
  }, [ms, enabled]);
  return now;
}
