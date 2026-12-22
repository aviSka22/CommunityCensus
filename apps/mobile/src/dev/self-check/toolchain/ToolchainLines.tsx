import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { space } from '@/design-system/tokens';
import { auth } from '@/services/auth';

import { formatCheck, runToolchainChecks, type CheckResult } from './checks';
import { phoneParts } from './phone-parts';
import { useNetworkLine } from './useNetworkLine';

type Holdings = Awaited<ReturnType<typeof auth.holdings>>;
const HELD = [
  ['session', 'Session'],
  ['device', 'Device code'],
  ['upload', 'Upload credential'],
] as const satisfies readonly (readonly [keyof Holdings, string])[];

/**
 * What the native parts of this build answer (S01). Technical lines, the same in both languages.
 * What stands below waits for them, so that nothing moves away under a finger.
 */
export function ToolchainLines({ children }: { children: ReactNode }) {
  const [results, setResults] = useState<readonly CheckResult[]>();
  const [holdings, setHoldings] = useState<Holdings>();
  const network = useNetworkLine();

  useEffect(() => {
    let mounted = true;
    void runToolchainChecks(phoneParts).then((finished) => {
      if (mounted) setResults(finished);
    });
    auth.holdings().then(
      (held) => mounted && setHoldings(held),
      () => undefined,
    );
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <>
      <View style={styles.list}>
        {[...(results ?? []), network].map((result) => (
          <AppText
            key={result.id}
            words={{ text: formatCheck(result) }}
            testID={`check-${result.id}`}
          />
        ))}
        {HELD.map(([id, label]) => (
          <AppText
            key={id}
            words={{ text: `${label}: ${holdings?.[id] === true ? 'held' : 'none'}` }}
            testID={`held-${id}`}
          />
        ))}
      </View>
      {results === undefined ? null : children}
    </>
  );
}

const styles = StyleSheet.create({ list: { gap: space.xs } });
