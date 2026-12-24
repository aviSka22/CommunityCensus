import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { space } from '../../tokens';
import { ChoiceRows, type Option } from '../choices/ChoiceRow';
import { BottomSheet } from '../structure/BottomSheet';
import { Card } from '../structure/Card';
import { WarningButton } from './buttons';

export interface RiskyActionSheetProps<Reason extends string> {
  readonly open: boolean;
  readonly title: Words;
  /** Exactly what will change, one line each. */
  readonly changes: readonly Words[];
  /** A coded list. There is no free text here. */
  readonly reasons: readonly Option<Reason>[];
  /** The words of the act itself, never "OK". */
  readonly confirm: Words;
  readonly onConfirm: (reason: Reason) => void;
  readonly onClose: () => void;
  readonly busy?: boolean;
  /**
   * "Confirm that it is you", the last step (S19). While it is there it stands in place of the
   * reasons and of the button. What will change stays in sight.
   */
  readonly proof?: { readonly content: ReactNode; readonly action?: ReactNode };
}

export function RiskyActionSheet<Reason extends string>({
  open,
  title,
  changes,
  reasons,
  confirm,
  onConfirm,
  onClose,
  busy = false,
  proof,
}: RiskyActionSheetProps<Reason>) {
  const [reason, setReason] = useState<Reason | null>(null);
  const [asked, setAsked] = useState(false);

  function close() {
    setReason(null);
    setAsked(false);
    onClose();
  }

  return (
    <BottomSheet
      open={open}
      title={title}
      onClose={close}
      testID="risky-action"
      action={
        proof === undefined ? (
          <WarningButton
            words={confirm}
            busy={busy}
            testID="risky-action-confirm"
            onPress={() => {
              setAsked(true);
              if (reason !== null) onConfirm(reason);
            }}
          />
        ) : (
          proof.action
        )
      }
    >
      <Card>
        <AppText words="risky.what_changes" role="labelStrong" />
        <View style={styles.changes}>
          {changes.map((change, index) => (
            <AppText key={index} words={change} />
          ))}
        </View>
      </Card>
      {proof === undefined ? (
        <ChoiceRows
          label="risky.reason"
          required
          options={reasons}
          value={reason}
          onChange={setReason}
          error={asked && reason === null ? 'risky.reason_missing' : undefined}
        />
      ) : (
        proof.content
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ changes: { gap: space.xs } });
