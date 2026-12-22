import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ToolchainCheck } from '@/dev/toolchain-check/ToolchainCheck';
import { readAppInfo } from '@/services/app-info';

import { APP_NAME } from '../../config/identity';

/** Stands in until S05 brings Welcome and language. S04 moves its text into the language files. */
export function PlaceholderScreen() {
  const info = readAppInfo();
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {APP_NAME}
        </Text>
        {info.variant === 'production' ? null : <ToolchainCheck info={info} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16 },
  title: { fontSize: 22, lineHeight: 33, fontWeight: '600', color: '#14181D' },
});
