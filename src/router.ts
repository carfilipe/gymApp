import { useEffect, useState } from 'react';

export type Route =
  | { name: 'hoje' } | { name: 'plano' } | { name: 'evolucao'; exerciseId?: string }
  | { name: 'historico' } | { name: 'sessao'; id: string } | { name: 'treino'; id: string } | { name: 'definicoes' }
  | { name: 'exercicios' } | { name: 'exercicio'; id: string } | { name: 'gerador' };

export function parse(hash: string): Route {
  const [, a = '', rawB] = hash.replace(/^#/, '').split('/');
  const b = rawB ? decodeURIComponent(rawB) : undefined;
  switch (a) {
    case 'plano': return { name: 'plano' };
    case 'evolucao': return { name: 'evolucao', exerciseId: b };
    case 'historico': return b ? { name: 'sessao', id: b } : { name: 'historico' };
    case 'treino': return b ? { name: 'treino', id: b } : { name: 'hoje' };
    case 'definicoes': return { name: 'definicoes' };
    case 'gerador': return { name: 'gerador' };
    case 'exercicios': return b ? { name: 'exercicio', id: b } : { name: 'exercicios' };
    default: return { name: 'hoje' };
  }
}

/** Navega para `#/path`. Segmentos dinâmicos devem vir já codificados (use `seg`). */
export const go = (path: string, replace = false) => {
  const h = `#/${path}`;
  if (location.hash === h) return;
  if (replace) history.replaceState(null, '', h); else history.pushState(null, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};
export const seg = encodeURIComponent;

export function useRoute(): Route {
  const [r, setR] = useState(() => parse(location.hash));
  useEffect(() => {
    const f = () => setR(parse(location.hash));
    window.addEventListener('hashchange', f);
    window.addEventListener('popstate', f);
    return () => { window.removeEventListener('hashchange', f); window.removeEventListener('popstate', f); };
  }, []);
  return r;
}
