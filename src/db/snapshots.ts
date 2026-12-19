import Dexie, { type Table } from 'dexie';
import type { Backup } from './types';

/**
 * Cópias automáticas dos dados, guardadas numa base de dados à parte ("forja-snapshots").
 * São feitas antes de qualquer operação que substitua os dados (restaurar backup), para que
 * um ficheiro errado nunca apague o histórico sem volta. Ficam só no dispositivo; não substituem
 * o backup para o iCloud Drive.
 */
export interface Snapshot { id?: number; createdAt: number; reason: string; sessions: number; sets: number; data: Backup }

export const MAX_SNAPSHOTS = 3;

export class SnapshotDB extends Dexie {
  snapshots!: Table<Snapshot, number>;
  constructor(name = 'forja-snapshots') {
    super(name);
    this.version(1).stores({ snapshots: '++id, createdAt' });
  }
}

export const snapshotDb = new SnapshotDB();

/** Guarda uma cópia e mantém só as `MAX_SNAPSHOTS` mais recentes. */
export async function saveSnapshot(data: Backup, reason: string, s: SnapshotDB = snapshotDb): Promise<number> {
  return s.transaction('rw', s.snapshots, async () => {
    const id = await s.snapshots.add({ createdAt: Date.now(), reason, sessions: data.sessions.length, sets: data.sets.length, data });
    const old = await s.snapshots.orderBy('createdAt').reverse().offset(MAX_SNAPSHOTS).primaryKeys();
    if (old.length) await s.snapshots.bulkDelete(old);
    return id;
  });
}

/** Lista as cópias, mais recente primeiro (sem os dados, para não carregar tudo em memória). */
export async function listSnapshots(s: SnapshotDB = snapshotDb): Promise<Omit<Snapshot, 'data'>[]> {
  const all = await s.snapshots.orderBy('createdAt').reverse().toArray();
  return all.map(({ data: _d, ...rest }) => rest);
}

export async function getSnapshot(id: number, s: SnapshotDB = snapshotDb): Promise<Snapshot | undefined> {
  return s.snapshots.get(id);
}
