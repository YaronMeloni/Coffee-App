/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { Bean, Brew, Settings } from '@/data/types';

import {
  SETTINGS_KEY,
  allKeys,
  changedKeys,
  keyOf,
  markDirty,
  parseTime,
  runSync,
  type Dirty,
  type OutgoingRecord,
  type Remote,
  type RemoteRecord,
  type SyncedData,
} from '../engine';

const DEFAULTS: Settings = { grinderName: 'My grinder', grindStep: 1, finerIsLower: true };

function bean(id: string, name: string, createdAt = '2026-12-01T08:00:00.000Z'): Bean {
  return {
    id,
    name,
    roaster: 'Test Roasters',
    origin: 'Ethiopia',
    process: 'washed',
    roastLevel: 'light',
    notes: [],
    isFavorite: false,
    isFinished: false,
    createdAt,
  };
}

function brew(id: string, beanId: string, rating = 3, createdAt = '2026-12-02T08:00:00.000Z'): Brew {
  return {
    id,
    beanId,
    method: 'espresso',
    grind: 12,
    temp: 93,
    dose: 18,
    yield: 36,
    time: 28,
    createdAt,
    rating,
    balance: 0,
    strength: 0,
    flavors: [],
  };
}

/** In-memory stand-in for the Supabase `records` table of one account. */
class FakeServer {
  rows = new Map<string, RemoteRecord>();
  private clock = Date.parse('2026-12-17T09:00:00Z');
  pushes = 0;
  failPushes = false;

  remote(): Remote {
    return {
      pull: async (since) =>
        [...this.rows.values()]
          .filter((r) => since === null || parseTime(r.server_updated_at) > parseTime(since))
          .sort((a, b) => parseTime(a.server_updated_at) - parseTime(b.server_updated_at)),
      push: async (records: OutgoingRecord[]) => {
        if (this.failPushes) throw new TypeError('Failed to fetch');
        this.pushes++;
        for (const r of records) {
          this.clock += 1000;
          // Postgres-style timestamp with microseconds.
          const stamp = new Date(this.clock).toISOString().replace('Z', '123+00:00');
          this.rows.set(keyOf(r.kind, r.id), { ...r, server_updated_at: stamp });
        }
      },
    };
  }
}

/** One phone: its local data, its pending edits and its sync cursor. */
class Phone {
  data: SyncedData;
  dirty: Dirty = {};
  cursor: string | null = null;

  constructor(data: Partial<SyncedData> = {}) {
    this.data = { beans: [], brews: [], settings: DEFAULTS, ...data };
  }

  /** A local edit, recorded the way the app's store subscription records it. */
  edit(at: number, change: (d: SyncedData) => Partial<SyncedData>) {
    const next = { ...this.data, ...change(this.data) };
    this.dirty = markDirty(this.dirty, changedKeys(this.data, next), at);
    this.data = next;
  }

  sync(remote: Remote) {
    return runSync({
      remote,
      getData: () => this.data,
      applyData: (d) => (this.data = d),
      getDirty: () => this.dirty,
      setDirty: (d) => (this.dirty = d),
      getCursor: () => this.cursor,
      setCursor: (c) => (this.cursor = c),
    });
  }
}

const T = (minute: number) => Date.parse('2026-12-17T08:00:00Z') + minute * 60_000;
const names = (p: Phone) => p.data.beans.map((b) => b.name).sort();

describe('change tracking', () => {
  test('finds added, edited and removed records and ignores untouched ones', () => {
    const a = bean('a', 'A');
    const b = bean('b', 'B');
    const prev: SyncedData = { beans: [a, b], brews: [brew('w1', 'a')], settings: DEFAULTS };
    const next: SyncedData = {
      beans: [{ ...a, name: 'A2' }, bean('c', 'C')],
      brews: prev.brews,
      settings: { ...DEFAULTS, grindStep: 0.5 },
    };
    assert.deepEqual(changedKeys(prev, next).sort(), ['bean:a', 'bean:b', 'bean:c', SETTINGS_KEY].sort());
    assert.deepEqual(changedKeys(prev, prev), []);
  });

  test('reads Postgres timestamps with microseconds', () => {
    assert.equal(parseTime('2026-12-17T10:00:05.123456+00:00'), Date.parse('2026-12-17T10:00:05.123Z'));
  });
});

describe('syncing between phones', () => {
  test('a bean and brew logged on one phone appear on the other', async () => {
    const server = new FakeServer();
    const mine = new Phone();
    const other = new Phone();
    mine.edit(T(1), () => ({ beans: [bean('k', 'Kochere')], brews: [brew('w1', 'k', 5)] }));

    await mine.sync(server.remote());
    assert.deepEqual(mine.dirty, {}, 'everything uploaded');
    await other.sync(server.remote());

    assert.deepEqual(names(other), ['Kochere']);
    assert.equal(other.data.brews[0].rating, 5);
    assert.deepEqual(other.dirty, {}, 'downloads are not re-uploaded');
  });

  test('the newer edit wins, whichever phone syncs first', async () => {
    const server = new FakeServer();
    const mine = new Phone();
    const other = new Phone();
    mine.edit(T(1), () => ({ beans: [bean('k', 'Kochere')] }));
    await mine.sync(server.remote());
    await other.sync(server.remote());

    // Both edit offline; the other phone edits later.
    mine.edit(T(5), (d) => ({ beans: d.beans.map((b) => ({ ...b, name: 'Older edit' })) }));
    other.edit(T(9), (d) => ({ beans: d.beans.map((b) => ({ ...b, name: 'Newer edit' })) }));

    await mine.sync(server.remote());
    await other.sync(server.remote()); // its newer edit beats the server copy
    await mine.sync(server.remote()); // and replaces the older local one

    assert.deepEqual(names(mine), ['Newer edit']);
    assert.deepEqual(names(other), ['Newer edit']);
    assert.deepEqual(mine.dirty, {});
    assert.deepEqual(other.dirty, {});
  });

  test('deleting a bean deletes it and its brews on every phone', async () => {
    const server = new FakeServer();
    const mine = new Phone();
    const other = new Phone();
    mine.edit(T(1), () => ({
      beans: [bean('k', 'Kochere'), bean('p', 'Pink Bourbon')],
      brews: [brew('w1', 'k'), brew('w2', 'k'), brew('w3', 'p')],
    }));
    await mine.sync(server.remote());
    await other.sync(server.remote());

    // Same cascade as the store's deleteBean.
    mine.edit(T(2), (d) => ({
      beans: d.beans.filter((b) => b.id !== 'k'),
      brews: d.brews.filter((b) => b.beanId !== 'k'),
    }));
    await mine.sync(server.remote());
    await other.sync(server.remote());

    assert.deepEqual(names(other), ['Pink Bourbon']);
    assert.deepEqual(
      other.data.brews.map((b) => b.id),
      ['w3'],
    );
    assert.equal(server.rows.get('brew:w1')?.deleted, true, 'kept as a tombstone');
  });

  test('a new phone signing in keeps the account’s grinder settings', async () => {
    const server = new FakeServer();
    const mine = new Phone();
    mine.edit(T(1), () => ({ settings: { grinderName: 'Niche Zero', grindStep: 0.5, finerIsLower: true } }));
    await mine.sync(server.remote());

    // What signing in does with local data: upload it, but let the account's settings win.
    const fresh = new Phone({ beans: [bean('x', 'Local bean')] });
    fresh.dirty = markDirty({}, allKeys(fresh.data), T(3));
    fresh.dirty[SETTINGS_KEY] = 1;
    await fresh.sync(server.remote());

    assert.equal(fresh.data.settings.grinderName, 'Niche Zero');
    assert.equal(fresh.data.settings.grindStep, 0.5);
    assert.equal(server.rows.has('bean:x'), true, 'local bean added to the account');
    await mine.sync(server.remote());
    assert.deepEqual(names(mine), ['Local bean']);
  });

  test('a brand-new account takes the phone’s settings', async () => {
    const server = new FakeServer();
    const phone = new Phone({ settings: { grinderName: 'Comandante', grindStep: 1, finerIsLower: true } });
    phone.dirty = markDirty({}, allKeys(phone.data), T(1));
    phone.dirty[SETTINGS_KEY] = 1;
    await phone.sync(server.remote());
    assert.equal((server.rows.get(SETTINGS_KEY)?.data as Settings).grinderName, 'Comandante');
  });

  test('an edit made while a sync is running is kept and sent next time', async () => {
    const server = new FakeServer();
    const phone = new Phone();
    phone.edit(T(1), () => ({ beans: [bean('k', 'Kochere')] }));
    const base = server.remote();
    const racing: Remote = {
      pull: async (since) => {
        const rows = await base.pull(since);
        phone.edit(T(2), (d) => ({ beans: d.beans.map((b) => ({ ...b, name: 'Edited mid-sync' })) }));
        return rows;
      },
      push: base.push,
    };
    await phone.sync(racing);
    await phone.sync(server.remote());
    assert.equal((server.rows.get('bean:k')?.data as Bean).name, 'Edited mid-sync');
    assert.deepEqual(phone.dirty, {});
  });

  test('when offline, edits wait and are sent once back online', async () => {
    const server = new FakeServer();
    const phone = new Phone();
    phone.edit(T(1), () => ({ beans: [bean('k', 'Kochere')] }));
    server.failPushes = true;
    await assert.rejects(phone.sync(server.remote()));
    assert.deepEqual(Object.keys(phone.dirty), ['bean:k']);
    server.failPushes = false;
    await phone.sync(server.remote());
    assert.deepEqual(phone.dirty, {});
    assert.equal(server.rows.size, 1);
  });

  test('syncing again changes nothing', async () => {
    const server = new FakeServer();
    const mine = new Phone();
    mine.edit(T(1), () => ({ beans: [bean('k', 'Kochere')], brews: [brew('w1', 'k')] }));
    await mine.sync(server.remote());
    const before = JSON.stringify(mine.data);
    const pushes = server.pushes;
    await mine.sync(server.remote());
    await mine.sync(server.remote());
    assert.equal(JSON.stringify(mine.data), before);
    assert.equal(server.pushes, pushes, 'nothing re-uploaded');
  });

  test('large journals upload in batches', async () => {
    const server = new FakeServer();
    const phone = new Phone();
    const brews = Array.from({ length: 1201 }, (_, i) => brew(`w${i}`, 'k'));
    phone.edit(T(1), () => ({ beans: [bean('k', 'Kochere')], brews }));
    await phone.sync(server.remote());
    assert.equal(server.pushes, 3);
    assert.equal(server.rows.size, 1202); // the bean + 1201 brews (settings were not edited)
  });

  test('records from another device arrive newest first', async () => {
    const server = new FakeServer();
    const mine = new Phone();
    mine.edit(T(1), () => ({
      beans: [bean('old', 'Old', '2026-11-01T08:00:00.000Z'), bean('new', 'New', '2026-12-10T08:00:00.000Z')],
    }));
    await mine.sync(server.remote());
    const other = new Phone({ beans: [bean('mid', 'Mid', '2026-11-20T08:00:00.000Z')] });
    await other.sync(server.remote());
    assert.deepEqual(
      other.data.beans.map((b) => b.name),
      ['New', 'Mid', 'Old'],
    );
  });
});
