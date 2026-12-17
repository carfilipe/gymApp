import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ExerciseAnimation } from '../components/ExerciseAnimation';
import { ExerciseEditor } from '../components/ExerciseEditor';
import { filterExercises, MuscleFilter } from '../components/ExercisePicker';
import { Icon } from '../components/Icon';
import { MuscleMap } from '../components/MuscleMap';
import { Sheet } from '../components/Sheet';
import { toast } from '../components/Toast';
import { db, uid } from '../db/db';
import type { Media, Muscle } from '../db/types';
import { infoFor, youtubeSearch } from '../domain/exerciseInfo';
import { fmtDate, fmtNum } from '../domain/format';
import { e1rmSeries, records } from '../domain/stats';
import { go, seg } from '../router';

const initials = (s: string) => s.split(/\s+/).filter(w => w.length > 2).slice(0, 2).map(w => w[0]).join('').toUpperCase();

export function Exercises() {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const all = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []);
  const list = useMemo(() => filterExercises((all ?? []).filter(e => showArchived ? e.archived : !e.archived), q, muscle), [all, q, muscle, showArchived]);
  const groups = useMemo(() => {
    const m = new Map<Muscle, typeof list>();
    for (const e of list) m.set(e.muscle, [...(m.get(e.muscle) ?? []), e]);
    return [...m.entries()];
  }, [list]);

  return (
    <main className="screen with-tabs">
      <div className="row between">
        <div className="col" style={{ gap: 2 }}>
          <span className="eyebrow">Biblioteca{all ? ` · ${all.filter(e => !e.archived).length}` : ''}</span>
          <h1 className="title">Exercícios</h1>
        </div>
        <button className="btn sm pressed" onClick={() => setCreating(true)}><Icon name="plus" size={18} />Novo</button>
      </div>
      <input className="input" type="search" placeholder="Procurar exercício, músculo ou equipamento" value={q} onChange={e => setQ(e.target.value)} aria-label="Procurar exercício" />
      <MuscleFilter value={muscle} onChange={setMuscle} />
      {groups.map(([m, xs]) => (
        <section key={m} className="col">
          <span className="label">{m} · {xs.length}</span>
          <div className="list">
            {xs.map(e => (
              <button key={e.id} className="list-item" onClick={() => go(`exercicios/${seg(e.id)}`)}>
                <span className="avatar" aria-hidden="true">{initials(e.name) || '•'}</span>
                <span className="col grow" style={{ gap: 1 }}>
                  <span className="ellipsis">{e.name}</span>
                  <span className="muted xs">{e.equipment}{e.custom ? ' · criado por ti' : ''}</span>
                </span>
                <Icon name="next" size={18} />
              </button>
            ))}
          </div>
        </section>
      ))}
      {all && groups.length === 0 && <div className="empty">Nenhum exercício encontrado.<button className="btn" onClick={() => setCreating(true)}>+ Criar “{q || 'novo exercício'}”</button></div>}
      <button className="btn link" onClick={() => setShowArchived(!showArchived)}>{showArchived ? 'Ver exercícios ativos' : 'Ver arquivados'}</button>
      <Sheet open={creating} onClose={() => setCreating(false)} title="Novo exercício">
        <ExerciseEditor initialName={q} onCancel={() => setCreating(false)} onSaved={e => { setCreating(false); toast('Exercício criado.'); go(`exercicios/${seg(e.id)}`); }} />
      </Sheet>
    </main>
  );
}

export function ExerciseDetail({ id }: { id: string }) {
  const data = useLiveQuery(async () => {
    const ex = await db.exercises.get(id);
    const sets = await db.sets.where('exerciseId').equals(id).toArray();
    const media = await db.media.where('exerciseId').equals(id).sortBy('createdAt');
    return { ex, sets, media };
  }, [id]);
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState<Media | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!data) return <main className="screen with-tabs" />;
  const { ex, sets, media } = data;
  if (!ex) return <main className="screen with-tabs"><div className="empty">Exercício não encontrado.<button className="btn" onClick={() => go('exercicios')}>Voltar</button></div></main>;
  const info = infoFor(ex.id);
  const secondary = ex.secondary?.length ? ex.secondary : info?.secondary ?? [];
  const rec = records(sets);
  const series = e1rmSeries(sets);
  const last = series[series.length - 1];

  const addMedia = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of Array.from(files)) {
      if (!/^(image|video)\//.test(f.type)) { toast('Só imagens ou vídeos.'); continue; }
      if (f.size > 60 * 1024 * 1024) { toast('Ficheiro acima de 60 MB.'); continue; }
      await db.media.add({ id: uid(), exerciseId: ex.id, blob: f, type: f.type, createdAt: Date.now() });
    }
    toast('Adicionado.');
  };

  return (
    <main className="screen with-tabs">
      <button className="btn link" style={{ alignSelf: 'flex-start' }} onClick={() => history.length > 1 ? history.back() : go('exercicios')}><Icon name="back" size={18} />Exercícios</button>
      <div className="col" style={{ gap: 4 }}>
        <span className="eyebrow">{ex.muscle} · {ex.equipment}{ex.archived ? ' · arquivado' : ''}</span>
        <h1 className="title" style={{ fontSize: 32 }}>{ex.name}</h1>
      </div>

      <section className="card hero">
        <ExerciseAnimation exercise={ex} secondary={secondary} />
      </section>
      <section className="card">
        <span className="label">Músculos trabalhados</span>
        <MuscleMap primary={ex.muscle} secondary={secondary} />
        <div className="chips" style={{ justifyContent: 'center' }}>
          <span className="chip gold">{ex.muscle}</span>
          {secondary.map(m => <span key={m} className="chip">{m}</span>)}
        </div>
      </section>

      {sets.length > 0 && (
        <button className="card" onClick={() => go(`evolucao/${seg(ex.id)}`)}>
          <div className="row between"><span className="label">O teu registo</span><span className="accent small">Evolução ›</span></div>
          <div className="grid3">
            <div className="col" style={{ gap: 0 }}><span className="stat-l">e1RM máx.</span><span className="stat-v">{fmtNum(rec.bestE1rm, 1)}</span></div>
            <div className="col" style={{ gap: 0 }}><span className="stat-l">Carga máx.</span><span className="stat-v">{fmtNum(rec.heaviest, 2)}</span></div>
            <div className="col" style={{ gap: 0 }}><span className="stat-l">Sessões</span><span className="stat-v">{series.length}</span></div>
          </div>
          {last && <span className="muted xs">Última: {fmtDate(last.t)} · melhor série {fmtNum(last.bestSet.kg, 2)} kg × {last.bestSet.reps}</span>}
        </button>
      )}

      {info && (
        <section className="card">
          <span className="label">Como se faz</span>
          <ol className="steps">{info.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <hr className="rule" />
          <span className="label">Erros comuns</span>
          <ul className="dots">{info.mistakes.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </section>
      )}
      {ex.notes && <section className="card"><span className="label">As tuas notas</span><span className="text-2" style={{ whiteSpace: 'pre-wrap' }}>{ex.notes}</span></section>}

      <section className="card">
        <div className="row between"><span className="label">Fotos e vídeos</span><span className="muted xs">guardados só neste iPhone</span></div>
        {media.length > 0 && (
          <div className="media-grid">
            {media.map(m => <MediaThumb key={m.id} m={m} onOpen={() => setViewing(m)} />)}
          </div>
        )}
        <div className="grid2">
          <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="camera" size={18} />Adicionar</button>
          <a className="btn" href={youtubeSearch(ex.name)} target="_blank" rel="noopener noreferrer"><Icon name="external" size={18} />Ver vídeos</a>
        </div>
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={e => { void addMedia(e.target.files); e.target.value = ''; }} />
      </section>

      <div className="grid2">
        <button className="btn" onClick={() => setEditing(true)}><Icon name="edit" size={18} />Editar</button>
        <button className="btn" onClick={async () => { await db.exercises.update(ex.id, { archived: ex.archived ? 0 : 1 }); toast(ex.archived ? 'Reativado.' : 'Arquivado: deixa de aparecer nas listas.'); }}>
          {ex.archived ? 'Reativar' : 'Arquivar'}
        </button>
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Editar exercício">
        <ExerciseEditor initial={ex} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); toast('Guardado.'); }} />
      </Sheet>
      <Sheet open={!!viewing} onClose={() => setViewing(null)} title="Demonstração">
        {viewing && <MediaView m={viewing} />}
        {viewing && <button className="btn danger" onClick={async () => { await db.media.delete(viewing.id); setViewing(null); }}><Icon name="trash" size={18} />Apagar</button>}
      </Sheet>
    </main>
  );
}

function useObjectUrl(blob: Blob) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url;
}

function MediaThumb({ m, onOpen }: { m: Media; onOpen: () => void }) {
  const url = useObjectUrl(m.blob);
  return (
    <button onClick={onOpen} aria-label="Abrir demonstração">
      {m.type.startsWith('video') ? <video src={url} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : url && <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
    </button>
  );
}

function MediaView({ m }: { m: Media }) {
  const url = useObjectUrl(m.blob);
  if (!url) return null;
  return m.type.startsWith('video')
    ? <video src={url} controls playsInline style={{ width: '100%', borderRadius: 14 }} />
    : <img src={url} alt="Demonstração do exercício" style={{ width: '100%', borderRadius: 14 }} />;
}
