import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { clamp, formatTime } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { Fonts, Radius, Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { Button } from './button';
import { Icon } from './icon';
import { Stepper } from './stepper';
import { Tap } from './tap';
import { AppText } from './text';

/**
 * Built-in brew timer. Start it when you start the pump (or the pour), stop it
 * when you're done, and the time is recorded. A haptic tap marks the moment
 * you enter the target window, which you can change for your own recipe.
 */
export function ShotTimer({
  label,
  value,
  onChange,
  target,
  step,
  standard,
  onTargetChange,
  formatTarget = formatTime,
}: {
  label: string;
  value: number;
  onChange: (seconds: number) => void;
  target: [number, number];
  step: number;
  /** The method's usual window, to go back to. */
  standard?: [number, number];
  /** Lets you set your own target window. */
  onTargetChange?: (target: [number, number]) => void;
  /** How the target's From and To read while editing them. */
  formatTarget?: (seconds: number) => string;
}) {
  const { c } = useTheme();
  const [running, setRunning] = useState(false);
  const [editingTarget, setEditingTarget] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);
  const enteredWindow = useRef(false);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const s = (Date.now() - startedAt.current) / 1000;
      setElapsed(s);
      if (!enteredWindow.current && s >= target[0]) {
        enteredWindow.current = true;
        haptics.success();
      }
    }, 100);
    return () => clearInterval(id);
  }, [running, target]);

  const shown = running ? elapsed : value;
  const [lo, hi] = target;
  const scaleMax = hi * 1.35;
  const pos = clamp(shown / scaleMax, 0, 1);
  const inWindow = shown >= lo && shown <= hi;
  const custom = !!standard && (lo !== standard[0] || hi !== standard[1]);
  const targetText = `${custom ? 'Your target' : 'Target'} ${formatTime(lo)}–${formatTime(hi)}`;

  // From always stays below To: moving one past the other pushes it along.
  const setFrom = (v: number) => onTargetChange?.([v, Math.max(hi, v + step)]);
  const setTo = (v: number) => {
    const to = Math.max(v, step);
    onTargetChange?.([Math.max(0, Math.min(lo, to - step)), to]);
  };

  function toggle() {
    if (running) {
      setRunning(false);
      haptics.firm();
      onChange(Math.round(elapsed));
    } else {
      startedAt.current = Date.now();
      enteredWindow.current = false;
      setElapsed(0);
      setEditingTarget(false);
      setRunning(true);
      haptics.firm();
    }
  }

  const adjust = (dir: 1 | -1) => (
    <Pressable
      onPress={() => {
        haptics.select();
        onChange(Math.max(0, value + dir * step));
      }}
      disabled={running}
      hitSlop={8}
      accessibilityLabel={`${dir > 0 ? 'Add' : 'Remove'} ${step} seconds`}
      style={({ pressed }) => [
        styles.adjust,
        { backgroundColor: pressed ? c.surfacePressed : c.surfaceAlt, opacity: running ? 0.35 : 1 },
      ]}>
      <Icon name={dir > 0 ? 'add' : 'minus'} size={16} color={c.ink} weight="bold" />
    </Pressable>
  );

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
      <View style={styles.head}>
        <View style={styles.labelRow}>
          <Icon name="timer" size={13} color={c.inkSoft} />
          <AppText variant="eyebrow" tone="inkSoft">
            {label}
          </AppText>
        </View>
        {onTargetChange ? (
          <Tap
            onPress={() => setEditingTarget((e) => !e)}
            disabled={running}
            haptic="select"
            hitSlop={10}
            accessibilityLabel={`${targetText}. Change target`}
            accessibilityState={{ expanded: editingTarget }}
            style={styles.targetButton}>
            <AppText variant="caption" weight={custom ? '700' : '500'} color={custom ? c.accent : c.inkSoft}>
              {targetText}
            </AppText>
            <Icon name="edit" size={12} color={custom ? c.accent : c.inkSoft} />
          </Tap>
        ) : (
          <AppText variant="caption" tone="inkFaint">
            {targetText}
          </AppText>
        )}
      </View>

      {editingTarget && onTargetChange && (
        <View style={[styles.targetEditor, { borderColor: c.line }]}>
          <View style={{ gap: 2 }}>
            <AppText variant="headline">Your target</AppText>
            <AppText variant="footnote" tone="inkSoft">
              Set the time this recipe should take. The coach and the timer use it, and it’s saved with the recipe.
            </AppText>
          </View>
          <Stepper compact label="From" value={lo} onChange={setFrom} step={step} max={3600} format={formatTarget} />
          <Stepper
            compact
            label="To"
            value={hi}
            onChange={setTo}
            step={step}
            min={step}
            max={3600}
            format={formatTarget}
          />
          <View style={styles.targetActions}>
            {custom && standard ? (
              <Button
                label={`Use standard ${formatTime(standard[0])}–${formatTime(standard[1])}`}
                icon="reset"
                variant="ghost"
                onPress={() => onTargetChange(standard)}
                style={{ flexShrink: 1 }}
              />
            ) : (
              <View />
            )}
            <Button label="Done" variant="secondary" onPress={() => setEditingTarget(false)} />
          </View>
        </View>
      )}

      <View style={styles.readoutRow}>
        {adjust(-1)}
        <AppText
          style={[styles.readout, { fontFamily: Fonts.number }]}
          color={running ? c.accent : c.ink}
          tabular
          accessibilityLiveRegion="polite">
          {running ? `${formatTime(elapsed)}.${Math.floor((elapsed % 1) * 10)}` : formatTime(value)}
        </AppText>
        {adjust(1)}
      </View>

      <View style={styles.trackWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.track, { backgroundColor: c.surfaceAlt }]}>
          <View
            style={[
              styles.window,
              {
                left: `${(lo / scaleMax) * 100}%`,
                width: `${((hi - lo) / scaleMax) * 100}%`,
                backgroundColor: c.goodSoft,
                borderColor: c.good,
              },
            ]}
          />
        </View>
        <View
          style={[
            styles.marker,
            {
              left: `${pos * 100}%`,
              backgroundColor: inWindow ? c.good : c.accent,
              borderColor: c.surface,
            },
          ]}
        />
      </View>

      <Tap
        onPress={toggle}
        haptic={false}
        accessibilityLabel={running ? 'Stop timer' : 'Start timer'}
        style={[styles.go, { backgroundColor: running ? c.ink : c.accent }]}>
        <Icon name={running ? 'stop' : 'play'} size={16} color={running ? c.bg : c.accentInk} />
        <AppText variant="headline" color={running ? c.bg : c.accentInk}>
          {running ? 'Stop' : 'Start timer'}
        </AppText>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.lg, gap: Spacing.md },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  targetButton: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, marginLeft: Spacing.sm },
  targetEditor: { gap: Spacing.sm, paddingTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  targetActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  readoutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  readout: { fontSize: 56, lineHeight: 64, letterSpacing: -1 },
  adjust: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  trackWrap: { height: 18, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  window: { position: 'absolute', top: 0, bottom: 0, borderLeftWidth: 1.5, borderRightWidth: 1.5 },
  marker: {
    position: 'absolute',
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    borderWidth: 3,
  },
  go: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    paddingVertical: 14,
  },
});
