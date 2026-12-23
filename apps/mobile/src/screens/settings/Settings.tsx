import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { ListRow } from '@/design-system/components/structure/ListRow';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useOffline } from '@/services/network-state';

import { SETTINGS_ROWS, type SettingsRow } from './rows';

/** The profile row on Home is the one way here. */
export function SettingsScreen() {
  const router = useRouter();
  return (
    <SettingsView
      rows={SETTINGS_ROWS.filter((row) => row.isShown())}
      offline={useOffline()}
      // Not `push`: a row that is tapped again before its page stands there opens no second one.
      onOpen={({ href }) => router.navigate(href)}
      onBack={() => router.back()}
    />
  );
}

export interface SettingsViewProps {
  readonly rows: readonly SettingsRow[];
  readonly offline: boolean;
  readonly onOpen: (row: SettingsRow) => void;
  readonly onBack: () => void;
}

export function SettingsView({ rows, offline, onOpen, onBack }: SettingsViewProps) {
  return (
    <ScreenStates
      state="ready"
      offline={offline}
      top={<TopBar title="settings.title" onBack={onBack} />}
      testID="settings"
    >
      <View>
        {rows.map((row) => (
          <ListRow
            key={row.id}
            title={row.words}
            icon={row.icon}
            onPress={() => onOpen(row)}
            testID={`settings-${row.id}`}
          />
        ))}
      </View>
    </ScreenStates>
  );
}
