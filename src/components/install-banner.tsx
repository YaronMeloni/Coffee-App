import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { installContext } from '@/lib/app-link';
import { promptInstall, useInstallPrompt } from '@/lib/install-prompt';
import { Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { Button } from './button';
import { Icon } from './icon';
import { Card } from './screen';
import { AppText } from './text';

/**
 * Shown when Dialed is opened in a phone's browser rather than from the Home
 * Screen, e.g. by a friend who was sent the link.
 */
export function InstallBanner() {
  const { c } = useTheme();
  const [hidden, setHidden] = useState(false);
  const offer = useInstallPrompt();
  const { installed, phone } = installContext();
  if (Platform.OS !== 'web' || installed || phone === 'other' || hidden || offer.justInstalled) return null;

  return (
    <Card style={{ gap: Spacing.md }}>
      <View style={styles.row}>
        <View style={[styles.badge, { backgroundColor: c.accentSoft }]}>
          <Icon name="phone" size={18} color={c.accent} weight="semibold" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="headline">Add Dialed to your Home Screen</AppText>
          <AppText variant="subhead" tone="inkSoft">
            It opens full screen like an app and works offline. Best done before you start logging.
          </AppText>
        </View>
      </View>
      <View style={styles.buttons}>
        {offer.canInstall ? (
          // Chrome offered to install: one tap does it.
          <Button label="Install" icon="addToHome" style={{ flex: 1 }} onPress={() => promptInstall()} />
        ) : (
          <Button label="Show me how" icon="addToHome" style={{ flex: 1 }} onPress={() => router.push('/install')} />
        )}
        <Button label="Not now" variant="ghost" onPress={() => setHidden(true)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
