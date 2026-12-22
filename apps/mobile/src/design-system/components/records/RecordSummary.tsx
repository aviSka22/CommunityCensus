import { StyleSheet, View } from 'react-native';

import { useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';
import { STATUS, StatusPill, type Status } from '../feedback/StatusPill';

export interface RecordSummaryProps {
  /** The household's short code, as the server or the phone gave it. */
  readonly reference: string;
  readonly familyHead: string;
  readonly place: Words;
  readonly status: Status;
  /** "With your leader", "Sending now", or what the collector must do. */
  readonly statusDetail?: Words;
  readonly onPress: () => void;
  readonly testID?: string;
}

export function RecordSummary({
  reference,
  familyHead,
  place,
  status,
  statusDetail,
  onPress,
  testID,
}: RecordSummaryProps) {
  const { color } = useAppearance();
  const spoken = useSpoken();
  return (
    <AppPressable
      name={spoken(
        { text: familyHead },
        place,
        { text: reference },
        STATUS[status].words,
        statusDetail,
      )}
      onPress={onPress}
      pressedGround="background"
      testID={testID}
      style={[styles.record, { backgroundColor: color.surface, borderColor: color.border }]}
    >
      <AppText words={{ text: familyHead }} role="heading" />
      <AppText words={place} />
      <AppText words={{ text: reference }} tone="textSecondary" />
      <View style={styles.status}>
        <StatusPill status={status} />
        {statusDetail === undefined ? null : <AppText words={statusDetail} />}
      </View>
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
  status: { gap: space.xs, paddingTop: space.xs },
});
