import { StyleSheet, View } from 'react-native';

import { useSay, useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Mark, type MarkProps } from '../../base/Mark';
import { ANYWHERE, onceForTwo } from '../../base/second-tap';
import { useAppearance } from '../../theme/appearance';
import { lineHeight, shape, space, type } from '../../tokens';
import { STATUS, StatusPill, type Status } from '../feedback/StatusPill';

export interface RecordSummaryProps {
  /** The head of the family, or what the family is called while there is no name. */
  readonly title: Words;
  /** What tells it from another one: its village, its reference, a time. */
  readonly lines: readonly Words[];
  readonly status: Status;
  /** "With your leader", "Sending now", or what the collector must do. */
  readonly statusDetail?: Words;
  /** What else is to be seen at once. */
  readonly mark?: MarkProps;
  /** Opens it. Left out where this phone has nothing more to show of it. */
  readonly onPress?: () => void;
  readonly testID?: string;
}

/**
 * No summary is lower than this: its name, one line, its state, and the room around them, at the
 * smallest text size. For a list that has to know it.
 */
export const LOWEST_SUMMARY =
  2 * (space.lg + shape.border) +
  (type.heading.size + type.body.size + type.labelStrong.size) * lineHeight;

/** One household, or an unfinished one, in a list. */
export function RecordSummary(props: RecordSummaryProps) {
  const { title, lines, status, statusDetail, mark, onPress, testID } = props;
  const { color, stacks } = useAppearance();
  const say = useSay();
  const spoken = useSpoken();
  const name = spoken(title, ...lines, STATUS[status].words, statusDetail, mark?.words);
  const box = [styles.record, { backgroundColor: color.surface, borderColor: color.border }];
  const content = (
    <>
      {/* At 200 percent a long name would be broken in two on the smallest phone. */}
      <AppText words={title} role={stacks ? 'labelStrong' : 'heading'} />
      {lines.map((words, at) => (
        <AppText key={at} words={words} tone={at === 0 ? 'text' : 'textSecondary'} />
      ))}
      <View style={styles.status}>
        <StatusPill status={status} />
        {statusDetail === undefined ? null : <AppText words={statusDetail} />}
        {mark === undefined ? null : <Mark {...mark} />}
      </View>
    </>
  );
  if (onPress === undefined) {
    return (
      <View accessible accessibilityLabel={say(name)} testID={testID} style={box}>
        {content}
      </View>
    );
  }
  return (
    <AppPressable
      name={name}
      onPress={onceForTwo(onPress, ANYWHERE)}
      pressedGround="background"
      testID={testID}
      style={box}
    >
      {content}
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  record: {
    gap: space.xs,
    padding: space.lg,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  status: { gap: space.sm, paddingTop: space.xs },
});
