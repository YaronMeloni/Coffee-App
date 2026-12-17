import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { confirm } from '@/lib/confirm';
import type { IconName } from '@/lib/icons';
import { useNow } from '@/lib/use-now';
import { deleteAccount, signOut, syncNow, unsavedCount, useCloud, type CloudStatus } from '@/sync/cloud';
import { Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { Button } from './button';
import { Icon } from './icon';
import { Card } from './screen';
import { AppText } from './text';

/** Settings card: invite to create an account, or show the account and its saving status. */
export function AccountCard() {
  const userId = useCloud((s) => s.userId);
  return userId ? <SignedIn /> : <SignedOut />;
}

function SignedOut() {
  const { c } = useTheme();
  return (
    <Card style={{ gap: Spacing.md }}>
      <View style={styles.row}>
        <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
          <Icon name="cloudUpload" size={20} color={c.accent} weight="semibold" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="headline">Save your journal to the cloud</AppText>
          <AppText variant="subhead" tone="inkSoft">
            A free account keeps your beans, extractions and grinder settings safe, even if you delete the app or
            change phones.
          </AppText>
        </View>
      </View>
      <View style={styles.buttons}>
        <Button
          label="Create account"
          icon="cloudUpload"
          style={{ flex: 1 }}
          onPress={() => router.push('/account?mode=signup')}
        />
        <Button
          label="Sign in"
          variant="secondary"
          style={{ flex: 1 }}
          onPress={() => router.push('/account?mode=signin')}
        />
      </View>
    </Card>
  );
}

const STATUS: Record<CloudStatus, { icon: IconName; tone: 'good' | 'inkSoft' | 'danger' }> = {
  idle: { icon: 'cloudDone', tone: 'good' },
  syncing: { icon: 'cloudSync', tone: 'inkSoft' },
  offline: { icon: 'cloudOff', tone: 'inkSoft' },
  error: { icon: 'warning', tone: 'danger' },
  'signed-out': { icon: 'warning', tone: 'danger' },
  off: { icon: 'cloud', tone: 'inkSoft' },
};

function SignedIn() {
  const email = useCloud((s) => s.email);
  const status = useCloud((s) => s.status);
  const error = useCloud((s) => s.error);
  const lastSyncedAt = useCloud((s) => s.lastSyncedAt);
  const pending = useCloud((s) => Object.keys(s.dirty).length);
  const now = useNow();
  const { c } = useTheme();
  const [busy, setBusy] = useState<'signout' | 'delete' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const look = STATUS[status];
  const color = c[look.tone];
  const line = (() => {
    switch (status) {
      case 'syncing':
        return 'Saving…';
      case 'offline':
        return pending > 0
          ? `Offline. ${pending === 1 ? '1 change' : `${pending} changes`} will save when you’re back online.`
          : 'Offline. Changes will save when you’re back online.';
      case 'error':
        return `Couldn’t save: ${error ?? 'unknown error'}`;
      case 'signed-out':
        return 'Signed out on this phone. Sign in again to keep saving.';
      default:
        if (pending > 0) return 'Saving…';
        return lastSyncedAt ? `All changes saved · ${formatAgo(lastSyncedAt, now.getTime())}` : 'Connecting…';
    }
  })();

  async function onSignOut() {
    setActionError(null);
    setBusy('signout');
    await syncNow();
    const unsaved = unsavedCount();
    setBusy(null);
    const ok = await confirm({
      title: 'Sign out?',
      message:
        unsaved > 0
          ? `${unsaved === 1 ? '1 change hasn’t' : `${unsaved} changes haven’t`} reached your account yet and will be lost. Sign out anyway?`
          : 'Your journal stays safe in your account. It will be removed from this phone until you sign in again.',
      confirmLabel: 'Sign out',
      destructive: unsaved > 0,
    });
    if (ok) await signOut();
  }

  async function onDelete() {
    setActionError(null);
    const ok = await confirm({
      title: 'Delete your account?',
      message:
        'This permanently deletes your account and every bean, extraction and setting saved in it, on all your devices. This can’t be undone.',
      confirmLabel: 'Delete account',
      destructive: true,
    });
    if (!ok) return;
    setBusy('delete');
    try {
      await deleteAccount();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card style={{ gap: Spacing.md }}>
      <View style={styles.row}>
        <View style={[styles.avatar, { backgroundColor: c.hero }]}>
          <AppText variant="headline" color={c.crema}>
            {(email ?? '?').slice(0, 1).toUpperCase()}
          </AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="headline" numberOfLines={1}>
            {email ?? 'Your account'}
          </AppText>
          <View style={styles.status} accessibilityLiveRegion="polite">
            {status === 'syncing' ? (
              <ActivityIndicator size="small" color={c.inkSoft} style={{ transform: [{ scale: 0.7 }] }} />
            ) : (
              <Icon name={look.icon} size={14} color={color} />
            )}
            <AppText variant="subhead" color={look.tone === 'good' ? c.inkSoft : color} style={{ flex: 1 }}>
              {line}
            </AppText>
          </View>
        </View>
      </View>

      {status === 'signed-out' && (
        <Button label="Sign in again" icon="cloud" onPress={() => router.push('/account?mode=signin')} />
      )}
      {status === 'error' && (
        <Button label="Try again" icon="reset" variant="secondary" onPress={() => void syncNow()} />
      )}
      {actionError && (
        <AppText variant="subhead" color={c.danger}>
          {actionError}
        </AppText>
      )}

      <View style={styles.buttons}>
        <Button
          label={busy === 'signout' ? 'Saving…' : 'Sign out'}
          icon="logout"
          variant="secondary"
          disabled={busy !== null}
          style={{ flex: 1 }}
          onPress={onSignOut}
        />
        <Button
          label={busy === 'delete' ? 'Deleting…' : 'Delete account'}
          variant="danger"
          disabled={busy !== null}
          style={{ flex: 1 }}
          onPress={onDelete}
        />
      </View>
    </Card>
  );
}

function formatAgo(then: number, now: number): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  buttons: { flexDirection: 'row', gap: Spacing.sm },
});
