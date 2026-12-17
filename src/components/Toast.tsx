import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

let push: ((m: string) => void) | null = null;
/** Mostra uma mensagem curta no topo do ecrã. */
export const toast = (m: string) => push?.(m);

export function ToastHost() {
  const [msg, setMsg] = useState('');
  useEffect(() => { push = (m: string) => setMsg(m); return () => { push = null; }; }, []);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 2400); return () => clearTimeout(t); }, [msg]);
  // Portal em body, como as folhas: assim fica por cima de uma folha aberta.
  return msg ? createPortal(<div className="toast" role="status" onClick={() => setMsg('')}>{msg}</div>, document.body) : null;
}
