/**
 * Accounts and cloud saving.
 *
 * Signing in links this device's journal to a Supabase account. From then on
 * every local edit is recorded and synced in the background: shortly after an
 * edit, when the app comes back to the foreground, when the connection
 * returns, and every couple of minutes while the app is open.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createClient,
  isAuthRetryableFetchError,
  type AuthError,
  type Session,
  type SupabaseClient,
  type User,
} from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_SETTINGS, useStore } from '@/data/store';

import { SUPABASE_KEY, SUPABASE_URL, cloudEnabled } from './config';
import {
  SETTINGS_KEY,
  allKeys,
  changedKeys,
  markDirty,
  runSync,
  type Dirty,
  type OutgoingRecord,
  type Remote,
  type RemoteRecord,
  type SyncedData,
} from './engine';
import { friendlyError, isOfflineError } from './errors';

export { cloudEnabled };

export type CloudStatus =
  /** No account on this device. */
  | 'off'
  /** Signed in, everything saved. */
  | 'idle'
  | 'syncing'
  /** Signed in, waiting for a connection. */
  | 'offline'
  | 'error'
  /** This device was linked to an account but the sign-in has expired. */
  | 'signed-out';

interface CloudState {
  userId: string | null;
  email: string | null;
  cursor: string | null;
  dirty: Dirty;
  lastSyncedAt: number | null;
  nudgeDismissed: boolean;
  // Not persisted:
  status: CloudStatus;
  error: string | null;
  hydrated: boolean;
}

export const useCloud = create<CloudState>()(
  persist(
    (): CloudState => ({
      userId: null,
      email: null,
      cursor: null,
      dirty: {},
      lastSyncedAt: null,
      nudgeDismissed: false,
      status: 'off',
      error: null,
      hydrated: false,
    }),
    {
      name: 'dialed:cloud:v1',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ userId, email, cursor, dirty, lastSyncedAt, nudgeDismissed }) => ({
        userId,
        email,
        cursor,
        dirty,
        lastSyncedAt,
        nudgeDismissed,
      }),
      onRehydrateStorage: () => () => {
        useCloud.setState((s) => ({ hydrated: true, status: s.userId ? 'idle' : 'off' }));
      },
    },
  ),
);

export const supabase: SupabaseClient | null = cloudEnabled
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

// ---------------------------------------------------------------------------
// Local data plumbing

function snapshot(): SyncedData {
  const { beans, brews, settings } = useStore.getState();
  return { beans, brews, settings };
}

/** Set while writing server changes into the store, so they aren't recorded as local edits. */
let applyingRemote = false;

function writeLocal(data: Partial<SyncedData>) {
  applyingRemote = true;
  try {
    useStore.setState(data);
  } finally {
    applyingRemote = false;
  }
}

function clearLocal() {
  writeLocal({ beans: [], brews: [], settings: DEFAULT_SETTINGS });
}

function supabaseRemote(client: SupabaseClient, userId: string): Remote {
  const PAGE = 1000;
  return {
    async pull(since) {
      const rows: RemoteRecord[] = [];
      for (let from = 0; ; from += PAGE) {
        let query = client
          .from('records')
          .select('kind,id,data,deleted,updated_at,server_updated_at')
          .order('server_updated_at', { ascending: true })
          .order('kind', { ascending: true })
          .order('id', { ascending: true })
          .range(from, from + PAGE - 1);
        if (since) query = query.gt('server_updated_at', since);
        const { data, error } = await query;
        if (error) throw error;
        rows.push(...(data as RemoteRecord[]));
        if (data.length < PAGE) return rows;
      }
    },
    async push(records: OutgoingRecord[]) {
      const { error } = await client
        .from('records')
        .upsert(
          records.map((r) => ({ ...r, user_id: userId })),
          { onConflict: 'user_id,kind,id' },
        );
      if (error) throw error;
    },
  };
}

// ---------------------------------------------------------------------------
// Sync scheduling

let inflight: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Run a sync after `delayMs`, folding bursts of edits into one pass. */
export function scheduleSync(delayMs = 0) {
  if (!supabase) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delayMs);
}

/** Sync now. If a sync is already running, one more pass follows it. Never throws. */
export function syncNow(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (inflight) {
    again = true;
    return inflight;
  }
  inflight = (async () => {
    do {
      again = false;
      await syncPass();
    } while (again);
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function syncPass() {
  const client = supabase;
  const { userId } = useCloud.getState();
  if (!client || !userId) return;

  const { data, error: sessionError } = await client.auth.getSession();
  if (couldNotRefresh(sessionError)) {
    // The sign-in needs renewing but there's no connection; it's still valid.
    useCloud.setState({ status: 'offline', error: null });
    return;
  }
  if (!data.session || data.session.user.id !== userId) {
    useCloud.setState({ status: 'signed-out', error: null });
    return;
  }

  useCloud.setState({ status: 'syncing' });
  try {
    await runSync({
      remote: supabaseRemote(client, userId),
      getData: snapshot,
      applyData: writeLocal,
      getDirty: () => useCloud.getState().dirty,
      setDirty: (dirty) => useCloud.setState({ dirty }),
      getCursor: () => useCloud.getState().cursor,
      setCursor: (cursor) => useCloud.setState({ cursor }),
    });
    // Signed out (or switched account) while this pass was running: leave the new state alone.
    if (useCloud.getState().userId !== userId) return;
    useCloud.setState({ status: 'idle', error: null, lastSyncedAt: Date.now() });
  } catch (error) {
    if (useCloud.getState().userId !== userId) return;
    useCloud.setState(
      isOfflineError(error) ? { status: 'offline', error: null } : { status: 'error', error: friendlyError(error) },
    );
  }
}

// ---------------------------------------------------------------------------
// Start-up

let started = false;

/** Call once, after both stores have loaded from storage. */
export function startCloudSync() {
  const client = supabase;
  if (started || !client) return;
  started = true;

  // Record every local edit while signed in.
  useStore.subscribe((state, prev) => {
    if (applyingRemote || !useCloud.getState().userId) return;
    const keys = changedKeys(prev, state);
    if (keys.length === 0) return;
    useCloud.setState((s) => ({ dirty: markDirty(s.dirty, keys, Date.now()) }));
    scheduleSync(1500);
  });

  void client.auth.getSession().then(({ data, error }) => {
    if (couldNotRefresh(error)) useCloud.setState({ status: useCloud.getState().userId ? 'offline' : 'off' });
    else void reconcile(data.session);
  });

  client.auth.onAuthStateChange((event) => {
    if (event !== 'SIGNED_OUT') return;
    // Runs after Supabase's own work (it advises against calling it from here),
    // and after our signOut() has unlinked the device, which this must not undo.
    setTimeout(() => {
      if (useCloud.getState().userId) useCloud.setState({ status: 'signed-out', error: null });
    }, 0);
  });

  if (Platform.OS !== 'web') {
    // On native, keep the sign-in fresh only while the app is in use (Supabase's guidance).
    if (AppState.currentState === 'active') client.auth.startAutoRefresh();
  }
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      if (Platform.OS !== 'web') client.auth.startAutoRefresh();
      scheduleSync(0);
    } else if (Platform.OS !== 'web') {
      client.auth.stopAutoRefresh();
    }
  });
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('online', () => scheduleSync(0));
  }
  setInterval(() => {
    if (AppState.currentState === 'active') scheduleSync(0);
  }, 120_000);
}

/** A session refresh that failed only for lack of a connection (the sign-in is kept). */
function couldNotRefresh(error: AuthError | null): boolean {
  return !!error && (isAuthRetryableFetchError(error) || isOfflineError(error));
}

/** Line up the saved sign-in with the account this device was linked to. */
async function reconcile(session: Session | null) {
  const { userId } = useCloud.getState();
  if (!session) {
    useCloud.setState({ status: userId ? 'signed-out' : 'off' });
    return;
  }
  if (session.user.id === userId) {
    useCloud.setState({ status: 'idle' });
    await syncNow();
    return;
  }
  // Signed in without a linked journal (or as someone else): link this device to that account.
  await linkAccount(session.user, { keepLocal: !userId });
}

/**
 * Link this device to an account and sync. With `keepLocal`, what is on the
 * device is added to the account (the account's grinder settings win if it has
 * any); otherwise the device is cleared and filled from the account.
 */
async function linkAccount(user: User, { keepLocal }: { keepLocal: boolean }) {
  const prev = useCloud.getState();
  if (prev.userId === user.id) {
    // Signing back in to the same account: keep unsaved edits and carry on.
    useCloud.setState({ email: user.email ?? prev.email, status: 'idle', error: null });
    await syncNow();
    return;
  }

  let dirty: Dirty = {};
  if (prev.userId) {
    // This device belonged to someone else's account.
    clearLocal();
  } else if (keepLocal) {
    dirty = markDirty({}, allKeys(snapshot()), Date.now());
    dirty[SETTINGS_KEY] = 1; // oldest possible: an existing account's settings win
  } else {
    clearLocal();
  }

  useCloud.setState({
    userId: user.id,
    email: user.email ?? null,
    cursor: null,
    dirty,
    lastSyncedAt: null,
    status: 'idle',
    error: null,
  });
  await syncNow();
}

// ---------------------------------------------------------------------------
// Account actions (used by the account screen and Settings). They throw a
// friendly message on failure.

function requireClient(): SupabaseClient {
  if (!supabase) throw new Error('Cloud saving is not set up yet.');
  return supabase;
}

/** True when this device has a journal that isn't linked to any account yet. */
export function hasUnlinkedLocalData(): boolean {
  const { beans, brews } = useStore.getState();
  return !useCloud.getState().userId && (beans.length > 0 || brews.length > 0);
}

export async function createAccount(email: string, password: string) {
  const client = requireClient();
  const { data, error } = await client.auth.signUp({ email: email.trim(), password });
  if (error) throw new Error(friendlyError(error));
  if (!data.session || !data.user) {
    throw new Error(
      friendlyError({ code: 'email_not_confirmed', message: 'Email confirmation is turned on in Supabase.' }),
    );
  }
  await linkAccount(data.user, { keepLocal: true });
}

export async function signIn(email: string, password: string, { keepLocal }: { keepLocal: boolean }) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(friendlyError(error));
  await linkAccount(data.user, { keepLocal });
}

/** Number of edits on this device that haven't reached the account yet. */
export function unsavedCount(): number {
  return Object.keys(useCloud.getState().dirty).length;
}

/**
 * Sign out on this device only, and clear the journal from it (it stays in the
 * account). Call `syncNow()` first and warn about `unsavedCount()`.
 */
export async function signOut() {
  if (supabase) {
    // 'local' keeps the account signed in on the person's other devices.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  }
  clearTimeout(timer);
  useCloud.setState({
    userId: null,
    email: null,
    cursor: null,
    dirty: {},
    lastSyncedAt: null,
    status: 'off',
    error: null,
  });
  clearLocal();
}

/** Permanently delete the account and everything saved in it, then sign out. */
export async function deleteAccount() {
  const client = requireClient();
  const { error } = await client.rpc('delete_my_account');
  if (error) throw new Error(friendlyError(error));
  await signOut();
}
