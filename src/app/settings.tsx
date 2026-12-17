import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AccountCard } from '@/components/account-card';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Card, FormLabel, Screen, Section, SheetHeader } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { AppText } from '@/components/text';
import { useStore } from '@/data/store';
import { shareApp, type ShareResult } from '@/lib/app-link';
import { confirm } from '@/lib/confirm';
import { cloudEnabled, useCloud } from '@/sync/cloud';
import { Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

const STEPS = [1, 0.5, 0.25, 0.1];

export default function SettingsScreen() {
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const loadSampleData = useStore((s) => s.loadSampleData);
  const eraseAll = useStore((s) => s.eraseAll);
  const beanCount = useStore((s) => s.beans.length);
  const brewCount = useStore((s) => s.brews.length);
  const signedIn = useCloud((s) => s.userId !== null);
  const [shared, setShared] = useState<ShareResult | null>(null);
  const { c } = useTheme();

  async function onErase() {
    const ok = await confirm({
      title: 'Erase everything?',
      message: signedIn
        ? `This deletes ${beanCount} beans and ${brewCount} extractions from this phone and from your account, on all your devices. This can’t be undone.`
        : `This deletes ${beanCount} beans and ${brewCount} extractions from this device. This can’t be undone.`,
      confirmLabel: 'Erase',
      destructive: true,
    });
    if (ok) eraseAll();
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader title="Settings" onCancel={() => router.back()} onSave={() => router.back()} saveLabel="Done" />
      <Screen tabScreen={false} automaticallyAdjustKeyboardInsets contentStyle={{ paddingTop: Spacing.lg }}>
        {cloudEnabled && (
          <Section title="Account">
            <AccountCard />
          </Section>
        )}

        <Section title="Your grinder">
          <AppText variant="subhead" tone="inkSoft" style={{ marginTop: -Spacing.xs }}>
            The coach speaks in your grinder’s numbers, so tell it how your dial works.
          </AppText>
          <Field
            label="Grinder"
            placeholder="e.g. Niche Zero, Comandante, Baratza Encore"
            value={settings.grinderName}
            onChangeText={(grinderName) => updateSettings({ grinderName })}
          />
          <View>
            <FormLabel hint="smallest change you make">Grind step</FormLabel>
            <Segmented<number>
              value={settings.grindStep}
              onChange={(grindStep) => updateSettings({ grindStep })}
              options={STEPS.map((s) => ({ value: s, label: String(s) }))}
            />
          </View>
          <View>
            <FormLabel>Direction</FormLabel>
            <Segmented<'lower' | 'higher'>
              value={settings.finerIsLower ? 'lower' : 'higher'}
              onChange={(v) => updateSettings({ finerIsLower: v === 'lower' })}
              options={[
                { value: 'lower', label: 'Lower = finer' },
                { value: 'higher', label: 'Higher = finer' },
              ]}
            />
          </View>
        </Section>

        <Section title="Share Dialed">
          <Card style={{ gap: Spacing.md }}>
            <AppText variant="subhead" tone="inkSoft">
              Send friends the link. They follow the steps to add Dialed to their Home Screen and get their own
              private journal and grinder settings.
            </AppText>
            <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
              <Button
                label="Share with a friend"
                icon="share"
                style={{ flex: 1 }}
                onPress={async () => setShared(await shareApp())}
              />
              <Button label="Install steps" variant="secondary" onPress={() => router.push('/install')} />
            </View>
            {shared === 'copied' && (
              <AppText variant="footnote" tone="inkSoft">
                Link copied. Paste it into a message to a friend.
              </AppText>
            )}
          </Card>
        </Section>

        <Section title="Your data">
          <Card style={{ gap: Spacing.md }}>
            <AppText variant="subhead" tone="inkSoft">
              {beanCount} beans and {brewCount} extractions,{' '}
              {signedIn
                ? 'saved to your account and on this phone.'
                : cloudEnabled
                  ? 'stored only on this phone.'
                  : 'stored privately on this device. No account needed.'}
            </AppText>
            <Button label="Add sample beans" variant="secondary" icon="add" onPress={loadSampleData} />
            <Button label="Erase everything" variant="danger" icon="trash" onPress={onErase} />
          </Card>
        </Section>

        <AppText variant="caption" tone="inkFaint" align="center">
          Dialed · version 1.0
        </AppText>
      </Screen>
    </View>
  );
}
