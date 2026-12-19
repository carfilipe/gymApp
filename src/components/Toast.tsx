import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface ToastAction { label: string; run: () => void | Promise<void> }
type Msg = { text: string; action?: ToastAction; id: number };

let push: ((m: Msg) => void) | null = null;
let seq = 0;
/** Mostra uma mensagem curta no topo do ecrã, opcionalmente com um botão (ex.: Desfazer). */
export const toast = (text: string, action?: ToastAction) => push?.({ text, action, id: ++seq });

export function ToastHost() {
  const [msg, setMsg] = useState<Msg | null>(null);
  useEffect(() => { push = setMsg; return () => { push = null; }; }, []);
  useEffect(() => {
    if (!msg) return;
    // Com ação, fica mais tempo: dá para chegar ao botão com o polegar.
    const t = setTimeout(() => setMsg(null), msg.action ? 6000 : 2400);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  // Portal em body, como as folhas: assim fica por cima de uma folha aberta.
  return createPortal(
    <div className={`toast${msg.action ? ' with-action' : ''}`} role="status" onClick={() => setMsg(null)}>
      <span>{msg.text}</span>
      {msg.action && (
        <button className="btn sm" onClick={e => { e.stopPropagation(); const a = msg.action!; setMsg(null); void a.run(); }}>{msg.action.label}</button>
      )}
    </div>,
    document.body
  );
}
