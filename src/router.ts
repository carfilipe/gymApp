import { useEffect, useState } from 'react';

export type Route =
  | { name: 'hoje' } | { name: 'plano' } | { name: 'evolucao'; exerciseId?: string }
  | { name: 'historico' } | { name: 'sessao'; id: string } | { name: 'treino'; id: string } | { name: 'definicoes' };

export function parse(hash: string): Route {
  const [, a = '', b] = hash.replace(/^#/, '').split('/');
  switch (a) {
    case 'plano': return { name: 'plano' };
    case 'evolucao': return { name: 'evolucao', exerciseId: b ? decodeURIComponent(b) : undefined };
    case 'historico': return b ? { name: 'sessao', id: b } : { name: 'historico' };
    case 'treino': return b ? { name: 'treino', id: b } : { name: 'hoje' };
    case 'definicoes': return { name: 'definicoes' };
    default: return { name: 'hoje' };
  }
}

export const go = (path: string, replace = false) => {
  const h = `#/${path}`;
  if (replace) history.replaceState(null, '', h); else history.pushState(null, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};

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
