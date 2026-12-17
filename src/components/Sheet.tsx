import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Distância (px) a arrastar para baixo, a partir da pega/título, para fechar a folha. */
const DISMISS_PX = 90;

/**
 * Folha que sobe do fundo. É desenhada num portal em `document.body`, fora de `.screen`:
 * dentro de um ecrã com scroll (e com a animação `enter`, que usa transform) o iOS/WebKit
 * prendia a folha ao contexto de empilhamento do ecrã e a barra de separadores ficava por cima,
 * a tapar os botões do fundo e a roubar os toques.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const kb = useKeyboardInset(open);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);

  useEffect(() => { if (!open) setDrag(0); }, [open]);

  if (!open) return null;

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return; // o X continua a ser um toque normal
    start.current = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current));
  };
  const up = () => {
    if (start.current === null) return;
    start.current = null;
    if (drag > DISMISS_PX) onClose();
    else setDrag(0);
  };

  return createPortal(
    <div className="sheet-backdrop" style={kb ? { bottom: kb } : undefined} onClick={onClose}>
      <div
        className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
      >
        <div className="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="grabber" />
          <div className="row between">
            <h2 className="h2">{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Fechar">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Altura do teclado no iOS (o layout viewport não encolhe; só o visualViewport). */
function useKeyboardInset(active: boolean) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); setInset(0); };
  }, [active]);
  return inset;
}
