import { useState } from 'react';
import { db, uid } from '../db/db';
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type Muscle } from '../db/types';
import { MOTION_OPTIONS } from '../domain/motion';
import { ExerciseAnimation } from './ExerciseAnimation';

export const normName = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** Formulário de criar/editar exercício. Valida nome único e incremento. */
export function ExerciseEditor({ initial, initialName = '', onCancel, onSaved }:
  { initial?: Exercise; initialName?: string; onCancel: () => void; onSaved: (e: Exercise) => void }) {
  const [name, setName] = useState(initial?.name ?? initialName);
  const [muscle, setMuscle] = useState<Muscle>(initial?.muscle ?? 'Peito');
  const [equipment, setEquipment] = useState<Equipment>(initial?.equipment ?? 'Máquina');
  const [increment, setIncrement] = useState(String(initial?.increment ?? 2.5).replace('.', ','));
  const [secondary, setSecondary] = useState<Muscle[]>(initial?.secondary ?? []);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [motion, setMotion] = useState(initial?.motion ?? '');
  const [err, setErr] = useState('');

  const save = async () => {
    const n = name.trim().replace(/\s+/g, ' ');
    const inc = parseFloat(increment.replace(',', '.'));
    if (n.length < 2) return setErr('Nome demasiado curto.');
    if (n.length > 80) return setErr('Nome demasiado longo.');
    if (!Number.isFinite(inc) || inc < 0 || inc > 50) return setErr('Incremento inválido (0–50 kg).');
    const dup = await db.exercises.filter(e => e.id !== initial?.id && normName(e.name) === normName(n)).first();
    if (dup) return setErr('Já existe um exercício com esse nome.');
    const e: Exercise = { ...(initial ?? { id: uid(), custom: 1, archived: 0 }), name: n, muscle, equipment, increment: inc,
      secondary: secondary.filter(m => m !== muscle), notes: notes.trim() || undefined, motion: motion || undefined } as Exercise;
    await db.exercises.put(e);
    onSaved(e);
  };

  return (
    <div className="col" style={{ gap: 12 }}>
      <label className="field"><span>Nome</span><input className="input" value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
      <div className="grid2">
        <label className="field"><span>Músculo principal</span>
          <select className="input" value={muscle} onChange={e => setMuscle(e.target.value as Muscle)}>{MUSCLES.map(m => <option key={m}>{m}</option>)}</select>
        </label>
        <label className="field"><span>Equipamento</span>
          <select className="input" value={equipment} onChange={e => setEquipment(e.target.value as Equipment)}>{EQUIPMENT.map(m => <option key={m}>{m}</option>)}</select>
        </label>
      </div>
      <div className="field"><span>Músculos secundários</span>
        <div className="chips">
          {MUSCLES.filter(m => m !== muscle).map(m => (
            <button key={m} type="button" className={`btn sm${secondary.includes(m) ? ' pressed' : ''}`} aria-pressed={secondary.includes(m)}
              onClick={() => setSecondary(s => (s.includes(m) ? s.filter(x => x !== m) : [...s, m]))}>{m}</button>
          ))}
        </div>
      </div>
      <label className="field"><span>Animação do movimento</span>
        <select className="input" value={motion} onChange={e => setMotion(e.target.value)}>
          <option value="">{initial && !initial.custom ? 'A da biblioteca' : 'Automática (pelo músculo)'}</option>
          {MOTION_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      <ExerciseAnimation exercise={{ id: initial?.id ?? '', muscle, equipment, motion: motion || undefined }} secondary={secondary} size="sm" />
      <label className="field"><span>Incremento de carga para a progressão (kg)</span><input className="input" inputMode="decimal" value={increment} onChange={e => setIncrement(e.target.value)} /></label>
      <label className="field"><span>Notas de execução (setup, máquina, pistas)</span><textarea className="input" value={notes} onChange={e => setNotes(e.target.value)} /></label>
      {err && <span role="alert" style={{ color: 'var(--danger)' }}>{err}</span>}
      <div className="grid2"><button className="btn" onClick={onCancel}>Cancelar</button><button className="btn primary" style={{ minHeight: 46, fontSize: 15 }} onClick={save}>Guardar</button></div>
    </div>
  );
}
