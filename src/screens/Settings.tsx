import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { toast } from '../components/Toast';
import { db, exportBackup, importBackup, setsToCsv } from '../db/db';
import { getSnapshot, listSnapshots } from '../db/snapshots';
import { fmtDateLong } from '../domain/format';
import { saveFile } from '../lib/saveFile';
import { go } from '../router';

const LAST_BACKUP = 'forja.lastBackup';

export function Settings() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const counts = useLiveQuery(async () => ({ sessions: await db.sessions.count(), sets: await db.sets.count() }), []);
  // Recarrega a lista de cópias depois de cada importação/reposição.
  const [snapTick, setSnapTick] = useState(0);
  const snaps = useLiveQuery(() => listSnapshots().catch(() => []), [snapTick]);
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
      await importBackup(json); setSnapTick(t => t + 1);
      toast('Backup restaurado. Os dados anteriores ficaram numa cópia automática.');
    } catch (e) { toast(`Importação falhou: ${(e as Error).message}`); }
  };
  const doRestoreSnapshot = async (id: number) => {
    try {
      const snap = await getSnapshot(id);
      if (!snap) throw new Error('cópia não encontrada');
      if (!confirm(`Repor os dados de ${fmtDateLong(snap.createdAt)} (${snap.sessions} treinos)? Os dados atuais ficam numa nova cópia automática.`)) return;
      await importBackup(snap.data, undefined, undefined, 'Antes de repor uma cópia');
      setSnapTick(t => t + 1); toast('Cópia reposta.');
    } catch (e) { toast(`Não foi possível repor: ${(e as Error).message}`); }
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

      {snaps && snaps.length > 0 && (
        <section className="card" aria-label="Cópias automáticas">
          <span className="label">Cópias automáticas</span>
          <span className="text-2 small">Feitas antes de restaurar um backup (ficam as 3 últimas, só neste iPhone). Usa-as se restauraste o ficheiro errado.</span>
          {snaps.map(sn => (
            <div key={sn.id} className="row between" style={{ gap: 8 }}>
              <span className="small grow">{fmtDateLong(sn.createdAt)}, {new Date(sn.createdAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}<br /><span className="muted">{sn.sessions} treinos · {sn.sets} séries</span></span>
              <button className="btn sm" onClick={() => doRestoreSnapshot(sn.id!)}>Repor</button>
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <span className="label">Biblioteca</span>
        <button className="btn" onClick={() => go('exercicios')}>Gerir exercícios</button>
      </section>

      <section className="card">
        <span className="label">Instalar no iPhone</span>
        <span className="text-2" style={{ fontSize: 14 }}>No Safari: botão Partilhar → “Adicionar ao ecrã principal”. Abre sempre a partir do ícone: funciona offline, em ecrã inteiro e com armazenamento mais estável.</span>
      </section>

      <section className="card" aria-label="Aviso de saúde">
        <span className="label">Aviso</span>
        <span className="text-2" style={{ fontSize: 14 }}>A Forja dá orientações gerais de treino para adultos saudáveis e não substitui um profissional de saúde. Pára o exercício se sentires dor aguda, tonturas ou falta de ar. Em caso de lesão, doença ou dúvida, fala com um médico ou fisioterapeuta antes de seguir um plano.</span>
      </section>

      <span className="muted" style={{ fontSize: 12, textAlign: 'center' }}>Forja v{__APP_VERSION__}</span>
    </main>
  );
}
