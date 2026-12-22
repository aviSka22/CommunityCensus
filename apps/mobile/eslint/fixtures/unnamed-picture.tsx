import { Image, View } from 'react-native';

export const Example = () => (
  <View accessibilityRole="image">
    <Image source={{ uri: 'x' }} />
  </View>
);
