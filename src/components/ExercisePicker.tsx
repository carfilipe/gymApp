import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../db/db';
import { MUSCLES, type Exercise, type Muscle } from '../db/types';
import { ExerciseEditor, normName } from './ExerciseEditor';
import { Sheet } from './Sheet';

export function ExercisePicker({ open, onClose, onPick, title = 'Escolher exercício', suggested = [], suggestedLabel = 'Sugestões' }:
  { open: boolean; onClose: () => void; onPick: (e: Exercise) => void; title?: string; suggested?: Exercise[]; suggestedLabel?: string }) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [creating, setCreating] = useState(false);
  const all = useLiveQuery(() => db.exercises.orderBy('name').filter(e => !e.archived).toArray(), []) ?? [];
  const list = useMemo(() => filterExercises(all, q, muscle), [all, q, muscle]);

  return (
    <Sheet open={open} onClose={() => { setCreating(false); onClose(); }} title={creating ? 'Novo exercício' : title}>
      {creating ? (
        <ExerciseEditor initialName={q} onCancel={() => setCreating(false)} onSaved={e => { setCreating(false); onPick(e); }} />
      ) : (
        <>
          <input className="input" type="search" placeholder={`Procurar em ${all.length} exercícios`} value={q} onChange={e => setQ(e.target.value)} aria-label="Procurar exercício" />
          <MuscleFilter value={muscle} onChange={setMuscle} />
          {!q && !muscle && suggested.length > 0 && (
            <>
              <span className="label">{suggestedLabel}</span>
              <div className="list" aria-label={suggestedLabel}>
                {suggested.map(e => (
                  <button key={e.id} className="list-item" onClick={() => onPick(e)}>
                    <span className="grow">{e.name}</span><span className="muted xs">{e.muscle} · {e.equipment}</span>
                  </button>
                ))}
              </div>
              <span className="label">Todos</span>
            </>
          )}
          <div className="list">
            {list.map(e => (
              <button key={e.id} className="list-item" onClick={() => onPick(e)}>
                <span className="grow">{e.name}</span><span className="muted xs">{e.muscle} · {e.equipment}</span>
              </button>
            ))}
            {list.length === 0 && <div className="empty">Nenhum exercício encontrado.</div>}
          </div>
          <button className="btn" onClick={() => setCreating(true)}>+ Criar exercício{q ? ` “${q}”` : ''}</button>
        </>
      )}
    </Sheet>
  );
}

export function filterExercises(all: Exercise[], q: string, muscle: Muscle | null): Exercise[] {
  const words = normName(q).split(/\s+/).filter(Boolean);
  return all.filter(e => (!muscle || e.muscle === muscle) &&
    words.every(w => normName(`${e.name} ${e.muscle} ${e.equipment}`).includes(w)));
}

export function MuscleFilter({ value, onChange }: { value: Muscle | null; onChange: (m: Muscle | null) => void }) {
  return (
    <div className="hscroll" role="group" aria-label="Filtrar por músculo">
      <button className={`btn sm${!value ? ' pressed' : ''}`} aria-pressed={!value} onClick={() => onChange(null)}>Todos</button>
      {MUSCLES.map(m => (
        <button key={m} className={`btn sm${value === m ? ' pressed' : ''}`} aria-pressed={value === m} onClick={() => onChange(value === m ? null : m)}>{m}</button>
      ))}
    </div>
  );
}
