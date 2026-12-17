import { Fragment, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { Button } from './button';
import { Icon } from './icon';
import { AppText } from './text';

export interface CoachTip {
  title: string;
  detail: string;
  /** The taps in order, e.g. Share → Add to Home Screen → Add. */
  taps?: string[];
  /** Which of the taps the person asked about. */
  current?: number;
  /**
   * Where the browser's own button is, when it's on this phone: Safari keeps
   * Share in the bar below the page, Chrome keeps its ⋮ menu above it, on the right.
   */
  point?: 'down' | 'up-right';
}

/**
 * A pointer to a button that belongs to the browser rather than the page. A
 * website can't press those for you, so this shows where they are instead.
 */
export function InstallCoach({ tip, onClose }: { tip: CoachTip | null; onClose: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  if (!tip) return null;
  const up = tip.point === 'up-right';

  return (
    <Pressable
      style={[StyleSheet.absoluteFill, styles.backdrop]}
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel="Close tip">
      <View
        style={[
          styles.wrap,
          // Leave room below for the arrow to bounce without leaving the screen.
          up ? { top: insets.top + Spacing.sm } : { bottom: insets.bottom + Spacing.xl },
        ]}>
        <View style={[styles.bubble, { backgroundColor: c.hero }]} accessibilityRole="alert">
          <View style={styles.titleRow}>
            <AppText variant="headline" color={c.heroInk} style={{ flex: 1 }}>
              {tip.title}
            </AppText>
            {/* Chrome's menu is just above the page, on the right. The bubble covers the page's own header. */}
            {up && <Bounce direction="up" />}
          </View>
          <AppText variant="subhead" color={c.heroInkSoft}>
            {tip.detail}
          </AppText>
          {tip.taps && (
            <View style={styles.taps}>
              {tip.taps.map((label, i) => (
                <Fragment key={label}>
                  {i > 0 && <Icon name="arrowRight" size={14} color={c.heroInkSoft} />}
                  <View
                    style={[
                      styles.tap,
                      i === tip.current
                        ? { backgroundColor: c.crema, borderColor: c.crema }
                        : { borderColor: 'rgba(251, 242, 231, 0.28)' },
                    ]}>
                    <AppText
                      variant="footnote"
                      weight={i === tip.current ? '700' : '500'}
                      color={i === tip.current ? '#24150C' : c.heroInk}>
                      {label}
                    </AppText>
                  </View>
                </Fragment>
              ))}
            </View>
          )}
          <Button label="Got it" variant="crema" onPress={onClose} style={styles.gotIt} />
        </View>
        {tip.point === 'down' && <Bounce direction="down" />}
      </View>
    </Pressable>
  );
}

/** An arrow that nudges toward the browser's button. Holds still if the phone is set to reduce motion. */
function Bounce({ direction }: { direction: 'up' | 'down' }) {
  const { c } = useTheme();
  const [offset] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let stopped = false;
    const move = (toValue: number) =>
      Animated.timing(offset, {
        toValue,
        duration: 550,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: Platform.OS !== 'web',
      });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (stopped || reduce) return;
        loop = Animated.loop(Animated.sequence([move(direction === 'down' ? 8 : -8), move(0)]));
        loop.start();
      })
      .catch(() => {});
    return () => {
      stopped = true;
      loop?.stop();
    };
  }, [direction, offset]);

  return (
    <Animated.View
      style={[styles.arrow, { backgroundColor: c.crema, transform: [{ translateY: offset }] }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Icon name={direction} size={22} color="#24150C" weight="bold" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(18, 10, 6, 0.28)' },
  wrap: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
    pointerEvents: 'box-none',
  },
  bubble: { alignSelf: 'stretch', borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  taps: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  tap: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.pill, borderWidth: 1 },
  gotIt: { alignSelf: 'flex-end', marginTop: Spacing.xs },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
});
