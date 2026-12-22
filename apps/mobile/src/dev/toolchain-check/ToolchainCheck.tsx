import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { AppInfo } from '@/services/app-info';

import { formatCheck, runToolchainChecks, type CheckResult } from './checks';
import { phoneParts } from './phone-parts';
import { useNetworkLine } from './useNetworkLine';

/** Development and preview builds only. Plain text on purpose: S04 brings the design system. */
export function ToolchainCheck({ info }: { info: AppInfo }) {
  const [results, setResults] = useState<CheckResult[]>([]);
  const network = useNetworkLine();

  useEffect(() => {
    let mounted = true;
    void runToolchainChecks(phoneParts).then((finished) => {
      if (mounted) setResults(finished);
    });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <View style={styles.list}>
      <Text style={styles.line} testID="build-line">
        {`${info.variant}: ${info.version} (${info.buildNumber})`}
      </Text>
      {[...results, network].map((result) => (
        <Text key={result.id} style={styles.line} testID={`check-${result.id}`}>
          {formatCheck(result)}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 24 },
  line: { fontSize: 16, lineHeight: 24, color: '#14181D' },
});
