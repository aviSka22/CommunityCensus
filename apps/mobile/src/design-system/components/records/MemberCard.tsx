import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { ANYWHERE, onceForTwo } from '../../base/second-tap';
import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';

export interface MemberCardProps {
  /** Name, relation and age, as far as they are known. */
  readonly summary: readonly Words[];
  readonly open: boolean;
  readonly complete: boolean;
  readonly onToggle: () => void;
  /** That person's questions. */
  readonly children: ReactNode;
  readonly testID?: string;
}

/** One person of the family. The screen keeps one card open at a time (PA-52). */
export function MemberCard({
  summary,
  open,
  complete,
  onToggle,
  children,
  testID,
}: MemberCardProps) {
  const { color, stacks } = useAppearance();
  const spoken = useSpoken();
  const line = spoken(...summary);
  const words = <AppText words={line} role="labelStrong" />;
  return (
    <View
      testID={testID}
      style={[styles.card, { backgroundColor: color.background, borderColor: color.border }]}
    >
      <AppPressable
        name={spoken(line, complete ? 'card.complete' : 'card.incomplete')}
        state={{ expanded: open }}
        onPress={onceForTwo(onToggle, ANYWHERE)}
        style={styles.head}
        testID={testID === undefined ? undefined : `${testID}-head`}
      >
        <View style={styles.line}>
          <Icon
            name={complete ? 'success' : 'edit'}
            tone={complete ? 'success' : 'textSecondary'}
          />
          <View style={styles.beside}>{stacks ? null : words}</View>
          <Icon name={open ? 'fold' : 'unfold'} tone="textSecondary" />
        </View>
        {stacks ? words : null}
      </AppPressable>
      {open ? <View style={[styles.questions, stacks && styles.close]}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: shape.border, borderRadius: shape.radius },
  // A long name needs the whole width at 200 percent, so it stands under the marks then.
  head: { padding: space.md, gap: space.xs, borderRadius: shape.radius },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  beside: { flex: 1 },
  questions: { gap: space.xl, padding: space.md, paddingTop: space.sm },
  // The largest text needs the width.
  close: { paddingHorizontal: space.sm },
});
