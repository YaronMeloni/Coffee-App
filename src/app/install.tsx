import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Card, Screen, SheetHeader } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { AppText } from '@/components/text';
import { APP_HOST, installContext, shareApp, type ShareResult } from '@/lib/app-link';
import type { IconName } from '@/lib/icons';
import { Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Phone = 'ios' | 'android';

const ICON = require('@/assets/images/icon-192.png');

/** Step-by-step guide to putting Dialed on a phone's Home Screen. This is the page friends get sent. */
export default function InstallScreen() {
  const context = installContext();
  const [phone, setPhone] = useState<Phone>(context.phone === 'android' ? 'android' : 'ios');
  const { c } = useTheme();

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // Some phones add the page you were on to the Home Screen. Launched from
  // there, go straight to the app instead of the guide.
  useEffect(() => {
    if (Platform.OS === 'web' && installContext().installed && !router.canGoBack()) router.replace('/');
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader title="Install Dialed" onSave={close} saveLabel="Done" />
      <Screen tabScreen={false} contentStyle={{ paddingTop: Spacing.xl, gap: Spacing.xl }}>
        <View style={styles.hero}>
          <Image source={ICON} style={styles.appIcon} accessibilityLabel="Dialed app icon" />
          <AppText variant="title" align="center">
            Get Dialed on your phone
          </AppText>
          <AppText variant="callout" tone="inkSoft" align="center" style={{ maxWidth: 330 }}>
            Your coffee journal and dial-in coach. Free, no App Store needed, and it takes about 30 seconds.
          </AppText>
        </View>

        {context.installed ? (
          <Card style={styles.installed}>
            <Icon name="check" size={18} color={c.good} weight="bold" />
            <AppText variant="subhead" style={{ flex: 1 }}>
              Dialed is already installed on this phone. Use these steps to help a friend.
            </AppText>
          </Card>
        ) : null}

        <Segmented<Phone>
          value={phone}
          onChange={setPhone}
          options={[
            { value: 'ios', label: 'iPhone', icon: 'phone' },
            { value: 'android', label: 'Android', icon: 'phone' },
          ]}
        />

        <Card style={{ gap: Spacing.xl }}>
          {phone === 'ios' ? (
            <>
              <Step n={1} title="Open the link in Safari" detail="On iPhone it has to be Safari. The address is:">
                <Hint icon="link" label={APP_HOST} />
              </Step>
              <Step
                n={2}
                title="Tap the Share button"
                detail="It’s at the bottom of the screen. Don’t see it? Tap ••• first, then Share.">
                <Hint icon="share" label="Share" />
              </Step>
              <Step n={3} title="Tap Add to Home Screen" detail="Scroll down the list if you need to.">
                <Hint icon="addToHome" label="Add to Home Screen" />
              </Step>
              <Step n={4} title="Tap Add" detail="Top right. If you see “Open as Web App”, leave it switched on.">
                <Hint label="Add" strong />
              </Step>
              <Step n={5} title="Open Dialed from your Home Screen" detail="It opens full screen and works offline.">
                <AppIconHint />
              </Step>
            </>
          ) : (
            <>
              <Step n={1} title="Open the link in Chrome" detail="The address is:">
                <Hint icon="link" label={APP_HOST} />
              </Step>
              <Step n={2} title="Tap the ⋮ menu" detail="Top right of the screen.">
                <Hint icon="moreVertical" label="Menu" />
              </Step>
              <Step n={3} title="Tap Add to Home screen" detail="Some phones call it Install app.">
                <Hint icon="addToHome" label="Add to Home screen" />
              </Step>
              <Step n={4} title="Tap Install" detail="Or Add, depending on your phone.">
                <Hint label="Install" strong />
              </Step>
              <Step n={5} title="Open Dialed from your Home Screen" detail="It opens full screen and works offline.">
                <AppIconHint />
              </Step>
            </>
          )}
        </Card>

        <Card style={{ gap: Spacing.md }}>
          <View style={styles.row}>
            <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
              <Icon name="cloudUpload" size={18} color={c.accent} weight="semibold" />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="headline">Then create your free account</AppText>
              <AppText variant="subhead" tone="inkSoft">
                In Dialed, tap the gear icon at the top right, then Create account. Your beans, brews and grinder
                settings are private to you, and they’re saved even if you delete the app.
              </AppText>
            </View>
          </View>
          {phone === 'ios' && (
            <AppText variant="footnote" tone="inkSoft">
              Tip: create the account in the Home Screen app, not in Safari. They keep separate data on iPhone.
            </AppText>
          )}
        </Card>

        <ShareCard />
      </Screen>
    </View>
  );
}

function Step({ n, title, detail, children }: { n: number; title: string; detail?: string; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={styles.row} accessibilityLabel={`Step ${n}: ${title}. ${detail ?? ''}`}>
      <View style={[styles.number, { backgroundColor: c.hero }]}>
        <AppText variant="headline" color={c.crema}>
          {n}
        </AppText>
      </View>
      <View style={{ flex: 1, gap: 4, paddingTop: 2 }}>
        <AppText variant="headline">{title}</AppText>
        {detail && (
          <AppText variant="subhead" tone="inkSoft">
            {detail}
          </AppText>
        )}
        {children && <View style={styles.hintRow}>{children}</View>}
      </View>
    </View>
  );
}

/** A small picture of the button or address to look for on screen. */
function Hint({ icon, label, strong }: { icon?: IconName; label: string; strong?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.hint, { backgroundColor: c.surfaceAlt, borderColor: c.line }]}>
      {icon && <Icon name={icon} size={16} color={c.accent} weight="semibold" />}
      <AppText variant="callout" weight={strong ? '700' : '500'} color={strong ? c.accent : c.ink}>
        {label}
      </AppText>
    </View>
  );
}

function AppIconHint() {
  return (
    <View style={styles.homeIcon}>
      <Image source={ICON} style={styles.smallIcon} />
      <AppText variant="caption" tone="inkSoft">
        Dialed
      </AppText>
    </View>
  );
}

function ShareCard() {
  const { c } = useTheme();
  const [result, setResult] = useState<ShareResult | null>(null);
  return (
    <Card style={{ gap: Spacing.md }}>
      <View style={styles.row}>
        <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
          <Icon name="friends" size={18} color={c.accent} weight="semibold" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="headline">Share with a friend</AppText>
          <AppText variant="subhead" tone="inkSoft">
            Send them this page. They get their own private journal and grinder settings.
          </AppText>
        </View>
      </View>
      <Button label="Share Dialed" icon="share" onPress={async () => setResult(await shareApp())} />
      {result === 'copied' && (
        <AppText variant="footnote" tone="inkSoft" align="center">
          Link copied. Paste it into a message to a friend.
        </AppText>
      )}
      {result === 'failed' && (
        <AppText variant="footnote" tone="inkSoft" align="center">
          Couldn’t open sharing. Send them this address: {APP_HOST}/install
        </AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: Spacing.sm },
  appIcon: { width: 88, height: 88, borderRadius: 20, marginBottom: Spacing.xs },
  installed: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  number: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hintRow: { flexDirection: 'row', marginTop: 6 },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  homeIcon: { alignItems: 'center', gap: 4 },
  smallIcon: { width: 52, height: 52, borderRadius: 12 },
});
