import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Icon } from '@/design-system/base/Icon';
import { SecondaryButton } from '@/design-system/components/actions/buttons';
import { Screen } from '@/design-system/components/structure/Screen';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { space } from '@/design-system/tokens';
import { useSay } from '@/i18n';

import type { Line } from './sections';
import { ToolchainLines } from './toolchain/ToolchainLines';
import { useSections, type Opening } from './useSections';

/** One text, so that a flow finds the number under the ID and a screen reader says both together. */
function LineView({ section, line }: { section: string; line: Line }) {
  const say = useSay();
  const { id, words, value, ok } = line;
  const tone = ok === true ? 'success' : 'error';
  return (
    <View style={styles.line}>
      <AppText words={{ text: `${say(words)}: ${value}` }} testID={`check-${section}-${id}`} />
      {ok === null ? null : (
        <View style={styles.verdict} testID={`${ok ? 'ok' : 'failed'}-${section}-${id}`}>
          <Icon name={ok ? 'success' : 'error'} tone={tone} />
          <AppText
            words={ok ? 'self_check.right' : 'self_check.wrong'}
            role="labelStrong"
            tone={tone}
          />
        </View>
      )}
    </View>
  );
}

/** What a test build measures of itself: numbers, codes, IDs and hashes. Test builds only. */
export function SelfCheckScreen(props: Opening) {
  const router = useRouter();
  const { shown, found, reports, running, run } = useSections(props);
  return (
    <Screen top={<TopBar title="self_check.title" />} testID="self-check">
      <SecondaryButton
        words="gallery.open"
        onPress={() => router.push('/gallery')}
        testID="open-gallery"
      />
      <ToolchainLines>
        {shown.map(({ id: section, title, actions = [] }) => (
          <View key={section} style={styles.section}>
            <AppText words={title} role="heading" header />
            {found[section]?.map((line) => (
              <LineView key={line.id} section={section} line={line} />
            ))}
            {actions
              .filter(({ id, words }) => words !== null || reports[id] !== undefined)
              .map((action) => (
                <View key={action.id} style={styles.section}>
                  {action.words === null ? null : (
                    <SecondaryButton
                      words={action.words}
                      onPress={() => void run(section, action)}
                      busy={running === action.id}
                      disabled={running !== null}
                      testID={`do-${action.id}`}
                    />
                  )}
                  {reports[action.id]?.map((line) => (
                    <LineView key={line.id} section={section} line={line} />
                  ))}
                </View>
              ))}
          </View>
        ))}
      </ToolchainLines>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  line: { gap: space.xs },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
