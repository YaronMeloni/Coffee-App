import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { InstallCoach, type CoachTip } from '@/components/install-coach';
import { Card, Screen, SheetHeader } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Tap } from '@/components/tap';
import { AppText } from '@/components/text';
import { APP_HOST, APP_URL, copyText, inSafari, installContext, shareApp, type ShareResult } from '@/lib/app-link';
import type { IconName } from '@/lib/icons';
import { promptInstall, useInstallPrompt } from '@/lib/install-prompt';
import { Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Phone = 'ios' | 'android';

const ICON = require('@/assets/images/icon-192.png');

const IOS_TAPS = ['Share', 'Add to Home Screen', 'Add'];
const ANDROID_TAPS = ['⋮ Menu', 'Add to Home screen', 'Install'];

/** Step-by-step guide to putting Dialed on a phone's Home Screen. This is the page friends get sent. */
export default function InstallScreen() {
  const context = installContext();
  const [phone, setPhone] = useState<Phone>(context.phone === 'android' ? 'android' : 'ios');
  const [tip, setTip] = useState<CoachTip | null>(null);
  const offer = useInstallPrompt();
  const { c } = useTheme();
  // Only Safari on an iPhone, or Chrome on an Android phone, has its button where the pointer aims.
  const safari = context.phone === 'ios' && inSafari();
  const pointHere = (phone === 'ios' && safari) || (phone === 'android' && context.phone === 'android');
  const notSafari = phone === 'ios' && context.phone === 'ios' && !context.installed && !safari;

  // The browser's buttons can't be pressed by the page. Show where they are instead.
  const showIosTap = (current: number) =>
    setTip(
      notSafari
        ? {
            title: 'Open this page in Safari first',
            detail: 'Tap Copy link in step 1, then paste it into Safari’s address bar.',
          }
        : {
            title:
              current === 0
                ? pointHere
                  ? 'Safari’s Share button is down here'
                  : 'Share is in Safari’s bottom bar'
                : 'First tap Share in Safari’s bottom bar',
            detail: [
              'It’s the square with an arrow. Only see the address? Tap ••• first.',
              'Add to Home Screen is in the list that opens. Scroll down if you don’t see it.',
              'Then tap Add to Home Screen, and Add at the top right.',
            ][current],
            taps: IOS_TAPS,
            current,
            point: pointHere ? 'down' : undefined,
          },
    );

  // Chrome can do steps 2 to 4 itself when it has offered to install.
  const showAndroidTap = async (current: number) => {
    if (offer.canInstall && (await promptInstall()) !== 'unavailable') return;
    setTip({
      title:
        current === 0
          ? pointHere
            ? 'Chrome’s ⋮ menu is up here'
            : 'The ⋮ menu is at the top right of Chrome'
          : 'First open Chrome’s ⋮ menu',
      detail: [
        'Next to the address bar. In it, tap Add to Home screen or Install app.',
        'It’s at the top right. Add to Home screen (or Install app) is in that menu.',
        'Then tap Add to Home screen, then Install.',
      ][current],
      taps: ANDROID_TAPS,
      current,
      point: pointHere ? 'up-right' : undefined,
    });
  };

  const showHomeScreenTip = () =>
    setTip({
      title: 'Find Dialed on your Home Screen',
      detail:
        phone === 'ios'
          ? 'Go to your Home Screen and tap the Dialed icon. Create your account there, not in Safari.'
          : 'Tap the Dialed icon on your Home Screen or in your list of apps.',
    });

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

        {offer.justInstalled ? (
          <Card style={styles.installed}>
            <Icon name="check" size={18} color={c.good} weight="bold" />
            <AppText variant="subhead" style={{ flex: 1 }}>
              Dialed is installed. Open it from your Home Screen, then create your free account.
            </AppText>
          </Card>
        ) : offer.canInstall && !context.installed ? (
          <Card style={{ gap: Spacing.md }}>
            <View style={styles.row}>
              <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
                <Icon name="addToHome" size={18} color={c.accent} weight="semibold" />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="headline">Install in one tap</AppText>
                <AppText variant="subhead" tone="inkSoft">
                  Your browser can add Dialed to your Home Screen for you.
                </AppText>
              </View>
            </View>
            <Button label="Install Dialed" icon="addToHome" size="lg" onPress={() => promptInstall()} />
          </Card>
        ) : null}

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
              <Step
                n={1}
                title="Open the link in Safari"
                detail={
                  notSafari
                    ? 'You’re in another browser right now. Copy the link, then paste it into Safari:'
                    : 'On iPhone it has to be Safari. The address is:'
                }>
                <LinkHint />
              </Step>
              <Step
                n={2}
                title="Tap the Share button"
                detail="It’s at the bottom of the screen. Don’t see it? Tap ••• first, then Share.">
                <Hint icon="share" label="Share" onPress={() => showIosTap(0)} />
              </Step>
              <Step n={3} title="Tap Add to Home Screen" detail="Scroll down the list if you need to.">
                <Hint icon="addToHome" label="Add to Home Screen" onPress={() => showIosTap(1)} />
              </Step>
              <Step n={4} title="Tap Add" detail="Top right. If you see “Open as Web App”, leave it switched on.">
                <Hint label="Add" strong onPress={() => showIosTap(2)} />
              </Step>
              <Step n={5} title="Open Dialed from your Home Screen" detail="It opens full screen and works offline.">
                <AppIconHint onPress={showHomeScreenTip} />
              </Step>
            </>
          ) : (
            <>
              <Step n={1} title="Open the link in Chrome" detail="The address is:">
                <LinkHint />
              </Step>
              <Step n={2} title="Tap the ⋮ menu" detail="Top right of the screen.">
                <Hint icon="moreVertical" label="Menu" onPress={() => showAndroidTap(0)} />
              </Step>
              <Step n={3} title="Tap Add to Home screen" detail="Some phones call it Install app.">
                <Hint icon="addToHome" label="Add to Home screen" onPress={() => showAndroidTap(1)} />
              </Step>
              <Step n={4} title="Tap Install" detail="Or Add, depending on your phone.">
                <Hint label="Install" strong onPress={() => showAndroidTap(2)} />
              </Step>
              <Step n={5} title="Open Dialed from your Home Screen" detail="It opens full screen and works offline.">
                <AppIconHint onPress={showHomeScreenTip} />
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
      <InstallCoach tip={tip} onClose={() => setTip(null)} />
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

/** The button or address to look for on screen. Tapping it helps with that step. */
function Hint({
  icon,
  label,
  strong,
  onPress,
}: {
  icon?: IconName;
  label: string;
  strong?: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityHint="Shows where to find it"
      style={[styles.hint, { backgroundColor: c.surfaceAlt, borderColor: c.line }]}>
      {icon && <Icon name={icon} size={16} color={c.accent} weight="semibold" />}
      <AppText
        variant="callout"
        weight={strong ? '700' : '500'}
        color={strong ? c.accent : c.ink}
        style={styles.hintLabel}>
        {label}
      </AppText>
    </Tap>
  );
}

/** The app's address, and a button that copies it (in the native app, it opens the share sheet). */
function LinkHint() {
  const { c } = useTheme();
  const [copied, setCopied] = useState<boolean | null>(null);

  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const press = async () => {
    if (Platform.OS !== 'web') {
      await shareApp();
      return;
    }
    setCopied(await copyText(APP_URL));
  };

  return (
    <View style={styles.link}>
      <View style={styles.address}>
        <Icon name="link" size={16} color={c.accent} weight="semibold" />
        <AppText variant="callout" weight="600" selectable style={styles.hintLabel}>
          {APP_HOST}
        </AppText>
      </View>
      <Tap
        onPress={press}
        accessibilityLabel={copied ? 'Link copied' : `Copy the link ${APP_HOST}`}
        style={[
          styles.hint,
          copied
            ? { backgroundColor: c.accentSoft, borderColor: c.accent }
            : { backgroundColor: c.surfaceAlt, borderColor: c.line },
        ]}>
        <Icon name={copied ? 'check' : 'copy'} size={16} color={c.accent} weight="semibold" />
        <AppText variant="callout" weight="500" style={styles.hintLabel}>
          {copied ? 'Link copied' : 'Copy link'}
        </AppText>
      </Tap>
      {copied === false && (
        <AppText variant="footnote" tone="inkSoft">
          Couldn’t copy here. Type the address above into the address bar.
        </AppText>
      )}
    </View>
  );
}

function AppIconHint({ onPress }: { onPress: () => void }) {
  return (
    <Tap onPress={onPress} accessibilityLabel="Dialed icon" style={styles.homeIcon}>
      <Image source={ICON} style={styles.smallIcon} />
      <AppText variant="caption" tone="inkSoft">
        Dialed
      </AppText>
    </Tap>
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
  hintRow: { alignItems: 'flex-start', marginTop: 6 },
  hintLabel: { flexShrink: 1 },
  link: { alignSelf: 'stretch', alignItems: 'flex-start', gap: Spacing.sm },
  address: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  homeIcon: { alignItems: 'center', gap: 4 },
  smallIcon: { width: 52, height: 52, borderRadius: 12 },
});
