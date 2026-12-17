/**
 * Offline-first sync between this device's store and the cloud `records` table.
 *
 * The phone is always the source of truth for what you see: every edit is saved
 * locally first and remembered as "dirty" (key → time of the edit). A sync pass
 * then pulls what other devices changed, keeps whichever edit is newer
 * (last write wins, per record), and pushes the local edits that are left.
 * Deletions travel as tombstones (`deleted: true`) so other devices drop them too.
 *
 * Everything in this file is pure so it can be unit tested without a network.
 */
import type { Bean, Brew, Settings } from '@/data/types';

export type RecordKind = 'bean' | 'brew' | 'settings';

/** Settings are a single record per account. */
export const SETTINGS_ID = 'settings';
export const SETTINGS_KEY = 'settings:settings';

export interface SyncedData {
  beans: Bean[];
  brews: Brew[];
  settings: Settings;
}

/** A row of the `records` table, as the server returns it. */
export interface RemoteRecord {
  kind: RecordKind;
  id: string;
  data: unknown;
  deleted: boolean;
  /** When the edit was made on its device (ISO). Decides which edit wins. */
  updated_at: string;
  /** When the server stored it (ISO). Drives incremental pulls. */
  server_updated_at: string;
}

export type OutgoingRecord = Pick<RemoteRecord, 'kind' | 'id' | 'data' | 'deleted' | 'updated_at'>;

export interface Remote {
  /** Every record the server stored after `since` (everything when null), oldest first. */
  pull(since: string | null): Promise<RemoteRecord[]>;
  /** Insert or replace records. */
  push(records: OutgoingRecord[]): Promise<void>;
}

/** Local edits not yet confirmed by the server: record key → time of the edit (ms). */
export type Dirty = Record<string, number>;

export const keyOf = (kind: RecordKind, id: string) => `${kind}:${id}`;

export function parseKey(key: string): { kind: RecordKind; id: string } {
  const i = key.indexOf(':');
  return { kind: key.slice(0, i) as RecordKind, id: key.slice(i + 1) };
}

/**
 * Parses server timestamps. Postgres returns microseconds ("…:05.123456+00:00"),
 * which not every JavaScript engine accepts, so trim to milliseconds first.
 */
export function parseTime(iso: string): number {
  return Date.parse(iso.replace(/(\.\d{3})\d+/, '$1'));
}

/**
 * Keys of every record that differs between two snapshots. Store updates never
 * mutate objects in place, so a changed record is simply a different object.
 */
export function changedKeys(prev: SyncedData, next: SyncedData): string[] {
  const keys: string[] = [];
  diffList('bean', prev.beans, next.beans, keys);
  diffList('brew', prev.brews, next.brews, keys);
  if (prev.settings !== next.settings) keys.push(SETTINGS_KEY);
  return keys;
}

function diffList<T extends { id: string }>(kind: RecordKind, prev: T[], next: T[], out: string[]) {
  if (prev === next) return;
  const before = new Map(prev.map((item) => [item.id, item]));
  for (const item of next) {
    if (before.get(item.id) !== item) out.push(keyOf(kind, item.id));
    before.delete(item.id);
  }
  for (const id of before.keys()) out.push(keyOf(kind, id));
}

/** Keys of every record currently on the device. */
export function allKeys(data: SyncedData): string[] {
  return [
    ...data.beans.map((b) => keyOf('bean', b.id)),
    ...data.brews.map((b) => keyOf('brew', b.id)),
    SETTINGS_KEY,
  ];
}

export function markDirty(dirty: Dirty, keys: string[], at: number): Dirty {
  if (keys.length === 0) return dirty;
  const next = { ...dirty };
  for (const key of keys) next[key] = at;
  return next;
}

/** The records to upload for the given dirty keys (missing records become tombstones). */
export function outgoing(data: SyncedData, dirty: Dirty): OutgoingRecord[] {
  const beans = new Map(data.beans.map((b) => [b.id, b]));
  const brews = new Map(data.brews.map((b) => [b.id, b]));
  return Object.entries(dirty).map(([key, at]) => {
    const { kind, id } = parseKey(key);
    const record = kind === 'bean' ? beans.get(id) : kind === 'brew' ? brews.get(id) : data.settings;
    return {
      kind,
      id,
      data: record ?? null,
      deleted: record === undefined,
      updated_at: new Date(at).toISOString(),
    };
  });
}

/** Drops the edits that were uploaded, unless they were edited again meanwhile. */
export function settle(dirty: Dirty, pushed: Dirty): Dirty {
  const next = { ...dirty };
  for (const [key, at] of Object.entries(pushed)) {
    if (next[key] === at) delete next[key];
  }
  return next;
}

const byNewestCreated = (a: { createdAt: string }, b: { createdAt: string }) =>
  Date.parse(b.createdAt) - Date.parse(a.createdAt);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Merges records pulled from the server into the local data. A record edited on
 * this device more recently than the server copy is kept (it will be pushed);
 * otherwise the server copy wins and the local edit is dropped.
 */
export function applyIncoming(
  data: SyncedData,
  dirty: Dirty,
  cursor: string | null,
  rows: RemoteRecord[],
): { data: SyncedData; dirty: Dirty; cursor: string | null; applied: number } {
  const beans = new Map(data.beans.map((b) => [b.id, b]));
  const brews = new Map(data.brews.map((b) => [b.id, b]));
  let settings = data.settings;
  let nextDirty = dirty;
  let nextCursor = cursor;
  let applied = 0;
  let added = false;

  for (const row of rows) {
    if (!nextCursor || parseTime(row.server_updated_at) > parseTime(nextCursor)) {
      nextCursor = row.server_updated_at;
    }
    const key = keyOf(row.kind, row.id);
    const localAt = nextDirty[key];
    if (localAt !== undefined && localAt > parseTime(row.updated_at)) continue;
    if (localAt !== undefined) {
      nextDirty = { ...nextDirty };
      delete nextDirty[key];
    }

    if (row.kind === 'settings') {
      if (!row.deleted && isRecord(row.data)) {
        settings = { ...settings, ...(row.data as Partial<Settings>) };
        applied++;
      }
      continue;
    }

    const map = (row.kind === 'bean' ? beans : brews) as Map<string, Bean | Brew>;
    if (row.deleted) {
      if (map.delete(row.id)) applied++;
    } else if (isRecord(row.data) && row.data.id === row.id) {
      if (!map.has(row.id)) added = true;
      map.set(row.id, row.data as unknown as Bean | Brew);
      applied++;
    }
  }

  if (applied === 0) return { data, dirty: nextDirty, cursor: nextCursor, applied };

  // Keep existing order; new arrivals are slotted in by date, newest first.
  const order = <T extends { createdAt: string }>(list: T[]) => (added ? [...list].sort(byNewestCreated) : list);
  return {
    data: {
      beans: order([...beans.values()]),
      brews: order([...brews.values()]),
      settings,
    },
    dirty: nextDirty,
    cursor: nextCursor,
    applied,
  };
}

/** Pull from a little before the cursor, so a write committed late is never missed. */
export function pullSince(cursor: string | null, overlapMs: number): string | null {
  if (!cursor) return null;
  return new Date(parseTime(cursor) - overlapMs).toISOString();
}

export interface SyncIO {
  remote: Remote;
  getData: () => SyncedData;
  /** Replaces local data with merged server changes. Must not count as a local edit. */
  applyData: (data: SyncedData) => void;
  getDirty: () => Dirty;
  setDirty: (dirty: Dirty) => void;
  getCursor: () => string | null;
  setCursor: (cursor: string | null) => void;
}

/** One full sync pass: pull and merge, then push what is left. */
export async function runSync(io: SyncIO, { overlapMs = 10_000, chunkSize = 500 } = {}) {
  const rows = await io.remote.pull(pullSince(io.getCursor(), overlapMs));
  // Merge against the latest local state: the user may have edited during the pull.
  const merged = applyIncoming(io.getData(), io.getDirty(), io.getCursor(), rows);
  if (merged.applied > 0) io.applyData(merged.data);
  io.setDirty(merged.dirty);
  io.setCursor(merged.cursor);

  const pushing = { ...io.getDirty() };
  const records = outgoing(io.getData(), pushing);
  for (let i = 0; i < records.length; i += chunkSize) {
    await io.remote.push(records.slice(i, i + chunkSize));
  }
  io.setDirty(settle(io.getDirty(), pushing));
  return { pulled: rows.length, applied: merged.applied, pushed: records.length };
}
