import { StyleSheet, View } from 'react-native';

import { useStore } from '@/data/store';
import type { Bean, Brew } from '@/data/types';
import { gradeLabel } from '@/lib/grade';
import { averageRating } from '@/lib/stats';
import { Spacing } from '@/theme/tokens';

import { RatingInput } from './bean-glyph';
import { Chip } from './chip';
import { Card, Section } from './screen';
import { AppText } from './text';

/** Grade a bag and say whether you'd buy it again. Each tap saves straight away. */
export function GradeInputs({ bean, brews }: { bean: Bean; brews: Brew[] }) {
  const updateBean = useStore((s) => s.updateBean);
  const average = averageRating(brews);
  // Tapping the answer that's already picked takes it back.
  const answer = (buyAgain: boolean) =>
    updateBean(bean.id, { buyAgain: bean.buyAgain === buyAgain ? undefined : buyAgain });

  return (
    <View style={{ gap: Spacing.xl }}>
      <View style={{ gap: Spacing.sm }}>
        <RatingInput label="Bag grade" value={bean.grade ?? 0} onChange={(grade) => updateBean(bean.id, { grade })} />
        <AppText
          variant="headline"
          tone={bean.grade ? 'accent' : 'inkSoft'}
          weight={bean.grade ? '700' : '500'}
          accessibilityLiveRegion="polite">
          {gradeLabel(bean.grade) ?? 'Tap a bean to grade it'}
        </AppText>
        {average !== undefined && (
          <AppText variant="footnote" tone="inkSoft">
            Your {brews.length === 1 ? 'brew' : `${brews.length} brews`} scored {average.toFixed(1)} out of 5 on
            average.
          </AppText>
        )}
      </View>
      <View style={{ gap: Spacing.sm }}>
        <AppText variant="headline">Buy it again?</AppText>
        <View style={styles.answers}>
          <Chip label="Yes" icon="check" selected={bean.buyAgain === true} onPress={() => answer(true)} />
          <Chip label="No" icon="close" selected={bean.buyAgain === false} onPress={() => answer(false)} />
        </View>
      </View>
    </View>
  );
}

/** "Your verdict" on the bean page: did you like this coffee? */
export function BagGradeSection({ bean, brews }: { bean: Bean; brews: Brew[] }) {
  const updateBean = useStore((s) => s.updateBean);
  const graded = bean.grade !== undefined || bean.buyAgain !== undefined;

  return (
    <Section
      title="Your verdict"
      action={graded ? 'Clear' : undefined}
      onAction={() => updateBean(bean.id, { grade: undefined, buyAgain: undefined })}>
      <Card style={{ gap: Spacing.lg }}>
        {!graded && (
          <AppText variant="subhead" tone="inkSoft">
            {bean.isFinished
              ? 'Bag finished. How was it? Grade it so you know whether to buy it again.'
              : 'Do you like this coffee? Grade the bag so you remember next time you shop.'}
          </AppText>
        )}
        <GradeInputs bean={bean} brews={brews} />
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({ answers: { flexDirection: 'row', gap: Spacing.sm } });
