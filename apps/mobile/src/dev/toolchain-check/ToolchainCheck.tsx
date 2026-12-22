import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { space } from '@/design-system/tokens';
import type { AppInfo } from '@/services/app-info';
import { auth } from '@/services/auth';
import { collection } from '@/services/collection';
import { localStore } from '@/services/local-store';

import { formatCheck, runToolchainChecks, type CheckResult } from './checks';
import { phoneParts } from './phone-parts';
import {
  heldForLog,
  heldLines,
  readHeld,
  timingForLog,
  timingLines,
  type Held,
} from './store-lines';
import { useNetworkLine } from './useNetworkLine';

type Holdings = Awaited<ReturnType<typeof auth.holdings>>;
const HELD = [
  ['session', 'Session'],
  ['device', 'Device code'],
  ['upload', 'Upload credential'],
] as const satisfies readonly (readonly [keyof Holdings, string])[];

/** Development and preview builds only. Technical lines, the same in both languages. */
export function ToolchainCheck({ info }: { info: AppInfo }) {
  const [results, setResults] = useState<CheckResult[]>([]);
  const [holdings, setHoldings] = useState<Holdings>();
  const [held, setHeld] = useState<Held>();
  const [taken] = useState(() => collection.timing.taken());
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
    const records = localStore.records();
    if (records !== null) {
      void readHeld(records).then((found) => {
        // The emulator jobs read these lines (`e2e/form/run.ts`). Numbers and names of steps only.
        // eslint-disable-next-line no-console
        for (const line of [...timingForLog(taken), heldForLog(found)]) console.info(line);
        if (mounted) setHeld(found);
      });
    }
    return () => {
      mounted = false;
    };
  }, [taken]);

  const lines = [...(held === undefined ? [] : heldLines(held)), ...timingLines(taken)];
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
      {HELD.map(([id, label]) => (
        <AppText
          key={id}
          words={{ text: `${label}: ${holdings?.[id] === true ? 'held' : 'none'}` }}
          testID={`held-${id}`}
        />
      ))}
      {lines.map(([id, text]) => (
        <AppText key={id} words={{ text }} testID={id} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: space.xs, marginTop: space.md } });
