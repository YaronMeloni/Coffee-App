import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { GradeInputs } from '@/components/bag-grade';
import { Button } from '@/components/button';
import { Card, Screen, SheetHeader } from '@/components/screen';
import { AppText } from '@/components/text';
import { useBean, useStore } from '@/data/store';
import { brewsForBean } from '@/lib/stats';
import { Spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

/** Asked when a bag is marked finished: how was it, and would you buy it again? */
export default function GradeBagScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bean = useBean(id);
  const brews = useStore((s) => s.brews);
  const { c } = useTheme();

  const close = () => (router.canGoBack() ? router.back() : router.replace('/beans'));

  // Opened for a bean that no longer exists (deleted, or an old link): nothing to grade.
  useEffect(() => {
    if (!bean) close();
  }, [bean]);

  if (!bean) return null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader title="Bag finished" onSave={close} saveLabel="Done" />
      <Screen tabScreen={false} contentStyle={{ paddingTop: Spacing.xl, gap: Spacing.xl }}>
        <View style={{ gap: 4 }}>
          <AppText variant="title">How was {bean.name}?</AppText>
          <AppText variant="callout" tone="inkSoft">
            {[bean.roaster, bean.origin].filter(Boolean).join(' · ')}
          </AppText>
        </View>
        <Card>
          <GradeInputs bean={bean} brews={brewsForBean(brews, bean.id)} />
        </Card>
        <AppText variant="footnote" tone="inkSoft">
          You’ll see it on your Finished list. You can change your grade any time on the bean’s page.
        </AppText>
        <Button label="Done" size="lg" onPress={close} />
      </Screen>
    </View>
  );
}
