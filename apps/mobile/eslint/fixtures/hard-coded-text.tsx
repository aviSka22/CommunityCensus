import { View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';

export const Example = () => (
  <View accessibilityLabel="Save the entry">
    <AppText words={{ text: 'ಉಳಿಸಿ' }} />
    Save
  </View>
);
