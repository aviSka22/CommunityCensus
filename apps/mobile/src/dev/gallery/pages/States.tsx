import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { MainButton } from '@/design-system/components/actions/buttons';
import { EmptyState } from '@/design-system/components/feedback/EmptyState';
import { LoadingShape } from '@/design-system/components/feedback/LoadingShape';
import { ErrorState } from '@/design-system/states/ErrorState';
import { LoadingState } from '@/design-system/states/LoadingState';
import { OfflineStrip } from '@/design-system/states/OfflineStrip';
import { SuccessState } from '@/design-system/states/SuccessState';
import { space } from '@/design-system/tokens';

import { Example, nothing } from '../Example';
import { referenceOf } from '../family';

export function StatesPage() {
  return (
    <>
      <Example name="LoadingState">
        <LoadingState rows={2} />
        <View style={styles.slow}>
          <AppText words="state.loading_slow" />
          <LoadingShape rows={1} />
        </View>
      </Example>
      <Example name="EmptyState">
        <EmptyState
          words="gallery.sample_empty"
          action={{ words: 'gallery.sample_action', onPress: nothing }}
        />
      </Example>
      <Example name="OfflineStrip">
        <OfflineStrip />
      </Example>
      <Example name="ErrorState">
        <ErrorState what="gallery.sample_error" onRetry={nothing} />
      </Example>
      <Example name="SuccessState">
        <SuccessState
          words="gallery.thanks"
          lines={['gallery.short']}
          reference={referenceOf(0)}
          detail="state.kept_safe"
          action={<MainButton words="gallery.sample_action" onPress={nothing} />}
        />
      </Example>
    </>
  );
}

const styles = StyleSheet.create({ slow: { gap: space.lg } });
