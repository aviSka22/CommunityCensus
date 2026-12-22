import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { space } from '@/design-system/tokens';
import type { AppInfo } from '@/services/app-info';

import { formatCheck, runToolchainChecks, type CheckResult } from './checks';
import { phoneParts } from './phone-parts';
import { useNetworkLine } from './useNetworkLine';

/** Development and preview builds only. Technical lines, the same in both languages. */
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
      <AppText
        words={{ text: `${info.variant}: ${info.version} (${info.buildNumber})` }}
        testID="build-line"
      />
      {[...results, network].map((result) => (
        <AppText
          key={result.id}
          words={{ text: formatCheck(result) }}
          testID={`check-${result.id}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: space.xs, marginTop: space.md } });
