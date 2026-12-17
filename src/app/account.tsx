import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Icon } from '@/components/icon';
import { Screen, SheetHeader } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Tap } from '@/components/tap';
import { AppText } from '@/components/text';
import { useStore } from '@/data/store';
import { confirm } from '@/lib/confirm';
import { haptics } from '@/lib/haptics';
import { createAccount, hasUnlinkedLocalData, signIn, useCloud } from '@/sync/cloud';
import { Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Mode = 'signup' | 'signin';

const MIN_PASSWORD = 6;

export default function AccountScreen() {
  const params = useLocalSearchParams<{ mode?: Mode }>();
  const storedEmail = useCloud((s) => s.email);
  const status = useCloud((s) => s.status);
  const beanCount = useStore((s) => s.beans.length);
  const brewCount = useStore((s) => s.brews.length);
  const { c } = useTheme();

  const expired = status === 'signed-out';
  const [mode, setMode] = useState<Mode>(expired || params.mode === 'signin' ? 'signin' : 'signup');
  const [email, setEmail] = useState(() => storedEmail ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const signup = mode === 'signup';
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const passwordOk = password.length >= MIN_PASSWORD;

  async function submit() {
    if (busy) return;
    if (!emailOk) return setError('Enter your email address.');
    if (!passwordOk) return setError(`Your password needs at least ${MIN_PASSWORD} characters.`);
    setError(null);

    let keepLocal = true;
    if (!signup && hasUnlinkedLocalData()) {
      keepLocal = await confirm({
        title: 'Keep what’s on this phone?',
        message: `This phone has ${plural(beanCount, 'bean')} and ${plural(brewCount, 'extraction')} that aren’t in your account. Keep them and add them to your account? (Cancel removes them from this phone and shows only your account’s journal.)`,
        confirmLabel: 'Keep them',
      });
    }

    setBusy(true);
    try {
      if (signup) await createAccount(email, password);
      else await signIn(email, password, { keepLocal });
      haptics.success();
      router.back();
    } catch (e) {
      haptics.warning();
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader title={signup ? 'Create account' : 'Sign in'} onCancel={() => router.back()} />
      <Screen
        tabScreen={false}
        automaticallyAdjustKeyboardInsets
        contentStyle={{ paddingTop: Spacing.xl, gap: Spacing.xl }}>
        <View style={styles.intro}>
          <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
            <Icon name={signup ? 'cloudUpload' : 'cloud'} size={30} color={c.accent} weight="semibold" />
          </View>
          <AppText variant="title" align="center">
            {expired ? 'Sign in again' : signup ? 'Keep your journal safe' : 'Welcome back'}
          </AppText>
          <AppText variant="callout" tone="inkSoft" align="center" style={{ maxWidth: 340 }}>
            {expired
              ? 'Your sign-in on this phone has expired. Sign in to keep saving your journal.'
              : signup
                ? 'Your beans, extractions and grinder settings are saved to your account. Delete the app or change phones, sign in, and it’s all there.'
                : 'Sign in to bring back your beans, extractions and grinder settings.'}
          </AppText>
        </View>

        {!expired && (
          <Segmented<Mode>
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
            }}
            options={[
              { value: 'signup', label: 'New account' },
              { value: 'signin', label: 'I have one' },
            ]}
          />
        )}

        <View style={{ gap: Spacing.lg }}>
          <Field
            label="Email"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setError(null);
            }}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!busy}
          />
          <View>
            <Field
              ref={passwordRef}
              label="Password"
              hint={signup ? `at least ${MIN_PASSWORD} characters` : undefined}
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                setError(null);
              }}
              placeholder={signup ? 'Choose a password' : 'Your password'}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={signup ? 'new-password' : 'current-password'}
              textContentType={signup ? 'newPassword' : 'password'}
              returnKeyType="go"
              onSubmitEditing={submit}
              editable={!busy}
              style={{ paddingRight: 48 }}
            />
            <Tap
              onPress={() => setShowPassword((v) => !v)}
              haptic="select"
              hitSlop={10}
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              style={styles.reveal}>
              <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} color={c.inkSoft} />
            </Tap>
          </View>
        </View>

        {error && (
          <View style={[styles.error, { backgroundColor: c.sourSoft }]} accessibilityLiveRegion="polite">
            <Icon name="warning" size={16} color={c.danger} />
            <AppText variant="subhead" color={c.danger} style={{ flex: 1 }}>
              {error}
            </AppText>
          </View>
        )}

        <Button
          label={busy ? (signup ? 'Creating account…' : 'Signing in…') : signup ? 'Create account' : 'Sign in'}
          size="lg"
          icon={busy ? undefined : signup ? 'cloudUpload' : 'cloud'}
          disabled={busy}
          onPress={submit}
        />

        <View style={styles.notes}>
          <Note icon="lock" text="Private to you: only you can see your journal." />
          {signup && (
            <Note
              icon="cloudSync"
              text="Friends who use Dialed create their own account, with their own beans and grinder."
            />
          )}
          {signup && beanCount + brewCount > 0 && (
            <Note
              icon="cloudDone"
              text={`The ${plural(beanCount, 'bean')} and ${plural(brewCount, 'extraction')} on this phone are saved to the new account.`}
            />
          )}
        </View>
      </Screen>
    </View>
  );
}

function Note({ icon, text }: { icon: 'lock' | 'cloudSync' | 'cloudDone'; text: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.note}>
      <Icon name={icon} size={15} color={c.inkFaint} />
      <AppText variant="footnote" tone="inkSoft" style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

const styles = StyleSheet.create({
  intro: { alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.sm },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  reveal: { position: 'absolute', right: Spacing.md, bottom: 13, padding: 2 },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  notes: { gap: Spacing.sm, marginTop: Spacing.xs },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
});
