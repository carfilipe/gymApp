import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db, uid } from '../db/db';
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type Muscle } from '../db/types';
import { Sheet } from './Sheet';

export function ExercisePicker({ open, onClose, onPick, title = 'Escolher exercício' }:
  { open: boolean; onClose: () => void; onPick: (e: Exercise) => void; title?: string }) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [creating, setCreating] = useState(false);
  const all = useLiveQuery(() => db.exercises.orderBy('name').filter(e => !e.archived).toArray(), []) ?? [];

  const list = useMemo(() => {
    const n = norm(q);
    return all.filter(e => (!muscle || e.muscle === muscle) && (!n || norm(e.name).includes(n)));
  }, [all, q, muscle]);

  return (
    <Sheet open={open} onClose={onClose} title={creating ? 'Novo exercício' : title}>
      {creating ? (
        <NewExercise initialName={q} onCancel={() => setCreating(false)} onCreated={e => { setCreating(false); onPick(e); }} />
      ) : (
        <>
          <input className="input" placeholder="Procurar" value={q} onChange={e => setQ(e.target.value)} aria-label="Procurar exercício" />
          <div className="hscroll">
            <button className="btn sm" aria-pressed={!muscle} style={!muscle ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined} onClick={() => setMuscle(null)}>Todos</button>
            {MUSCLES.map(m => (
              <button key={m} className="btn sm" style={muscle === m ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
                aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>{m}</button>
            ))}
          </div>
          <div className="list">
            {list.map(e => (
              <button key={e.id} className="list-item" onClick={() => onPick(e)}>
                <span className="grow">{e.name}</span><span className="muted" style={{ fontSize: 13 }}>{e.muscle}</span>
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

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function NewExercise({ initialName, onCancel, onCreated }: { initialName: string; onCancel: () => void; onCreated: (e: Exercise) => void }) {
  const [name, setName] = useState(initialName);
  const [muscle, setMuscle] = useState<Muscle>('Peito');
  const [equipment, setEquipment] = useState<Equipment>('Máquina');
  const [increment, setIncrement] = useState('2,5');
  const [err, setErr] = useState('');
  const save = async () => {
    const n = name.trim();
    const inc = parseFloat(increment.replace(',', '.'));
    if (n.length < 2) return setErr('Nome demasiado curto.');
    if (!Number.isFinite(inc) || inc < 0) return setErr('Incremento inválido.');
    const dup = await db.exercises.filter(e => norm(e.name) === norm(n)).first();
    if (dup) return setErr('Já existe um exercício com esse nome.');
    const e: Exercise = { id: uid(), name: n, muscle, equipment, increment: inc, archived: 0 };
    await db.exercises.add(e);
    onCreated(e);
  };
  return (
    <div className="col" style={{ gap: 12 }}>
      <label className="field"><span>Nome</span><input className="input" value={name} onChange={e => setName(e.target.value)} /></label>
      <div className="grid2">
        <label className="field"><span>Grupo muscular</span>
          <select className="input" value={muscle} onChange={e => setMuscle(e.target.value as Muscle)}>{MUSCLES.map(m => <option key={m}>{m}</option>)}</select>
        </label>
        <label className="field"><span>Equipamento</span>
          <select className="input" value={equipment} onChange={e => setEquipment(e.target.value as Equipment)}>{EQUIPMENT.map(m => <option key={m}>{m}</option>)}</select>
        </label>
      </div>
      <label className="field"><span>Incremento de carga (kg)</span><input className="input" inputMode="decimal" value={increment} onChange={e => setIncrement(e.target.value)} /></label>
      {err && <span style={{ color: 'var(--danger)' }}>{err}</span>}
      <div className="grid2"><button className="btn" onClick={onCancel}>Cancelar</button><button className="btn primary" style={{ minHeight: 44, fontSize: 15 }} onClick={save}>Criar</button></div>
    </div>
  );
}
