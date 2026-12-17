import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { db, exportBackup, importBackup, setsToCsv } from '../db/db';
import { go } from '../router';

const LAST_BACKUP = 'forja.lastBackup';

async function saveFile(name: string, type: string, text: string) {
  const file = new File([text], name, { type });
  // No iPhone, a folha de partilha permite "Guardar em Ficheiros" / iCloud Drive.
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if ((e as Error).name === 'AbortError') throw e; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function Settings() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const counts = useLiveQuery(async () => ({ sessions: await db.sessions.count(), sets: await db.sets.count() }), []);
  const lastBackup = Number(localStorage.getItem(LAST_BACKUP) ?? 0);

  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null)); }, []);

  const stamp = new Date().toISOString().slice(0, 10);
  const doBackup = async () => {
    try {
      await saveFile(`forja-backup-${stamp}.json`, 'application/json', JSON.stringify(await exportBackup()));
      localStorage.setItem(LAST_BACKUP, String(Date.now())); toast('Backup criado.');
    } catch (e) { if ((e as Error).name !== 'AbortError') toast(`Erro: ${(e as Error).message}`); }
  };
  const doCsv = async () => {
    try {
      const [sets, sessions, exercises] = await Promise.all([db.sets.toArray(), db.sessions.toArray(), db.exercises.toArray()]);
      await saveFile(`forja-series-${stamp}.csv`, 'text/csv', '\uFEFF' + setsToCsv(sets, sessions, exercises));
    } catch (e) { if ((e as Error).name !== 'AbortError') toast(`Erro: ${(e as Error).message}`); }
  };
  const doImport = async (f: File) => {
    try {
      const json = JSON.parse(await f.text());
      if (!confirm('Substituir TODOS os dados atuais por este backup? Esta ação não pode ser desfeita.')) return;
      await importBackup(json); toast('Backup restaurado.');
    } catch (e) { toast(`Importação falhou: ${(e as Error).message}`); }
  };

  const daysSince = lastBackup ? Math.floor((Date.now() - lastBackup) / 86_400_000) : null;

  return (
    <main className="screen with-tabs">
      <button className="btn link" style={{ alignSelf: 'flex-start' }} onClick={() => go('hoje')}><Icon name="back" size={18} />Hoje</button>
      <h1 className="title">Definições</h1>

      <section className="card">
        <span className="label">Dados</span>
        <span className="text-2" style={{ fontSize: 14 }}>
          {counts ? `${counts.sessions} treinos · ${counts.sets} séries guardados neste iPhone.` : '…'}
        </span>
        <span style={{ fontSize: 13, color: daysSince == null || daysSince > 14 ? 'var(--warn)' : 'var(--text-2)' }}>
          {daysSince == null ? 'Nunca fizeste backup.' : `Último backup há ${daysSince} dia(s).`} Os dados vivem só neste dispositivo — faz backup regularmente para o iCloud Drive. As fotos/vídeos dos exercícios não entram no backup.
        </span>
        <button className="btn primary" onClick={doBackup}>Fazer backup (JSON)</button>
        <div className="grid2">
          <button className="btn" onClick={() => fileRef.current?.click()}>Restaurar backup</button>
          <button className="btn" onClick={doCsv}>Exportar CSV</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void doImport(f); e.target.value = ''; }} />
        <span className="muted" style={{ fontSize: 12 }}>Armazenamento persistente: {persisted == null ? 'desconhecido' : persisted ? 'sim' : 'não (adiciona a app ao ecrã principal)'}</span>
      </section>

      <section className="card">
        <span className="label">Biblioteca</span>
        <button className="btn" onClick={() => go('exercicios')}>Gerir exercícios</button>
      </section>

      <section className="card">
        <span className="label">Instalar no iPhone</span>
        <span className="text-2" style={{ fontSize: 14 }}>No Safari: botão Partilhar → “Adicionar ao ecrã principal”. Abre sempre a partir do ícone: funciona offline, em ecrã inteiro e com armazenamento mais estável.</span>
      </section>

      <span className="muted" style={{ fontSize: 12, textAlign: 'center' }}>Forja v{__APP_VERSION__}</span>
    </main>
  );
}
