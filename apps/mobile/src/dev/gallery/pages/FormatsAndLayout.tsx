import { View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { Card } from '@/design-system/components/structure/Card';
import { layout } from '@/design-system/tokens';
import { useFormat } from '@/i18n';

import { Example } from '../Example';

const MORNING = new Date('2026-12-19T03:35:00Z');
const EVENING = new Date('2027-02-28T14:20:00Z');

export function FormatsPage() {
  const format = useFormat();
  const lines: readonly (readonly [string, readonly string[]])[] = [
    ['date', [format.date(MORNING), format.date(EVENING)]],
    ['time', [format.time(MORNING), format.time(EVENING)]],
    ['dateTime', [format.dateTime(EVENING)]],
    ['calendarDate', [format.calendarDate('1968-05-01')]],
    ['number', [7, 1234, 123456, 1234567, 12345678].map(format.number)],
  ];
  return lines.map(([name, shown]) => (
    <Example key={name} name={name}>
      {shown.map((text) => (
        <AppText key={text} words={{ text }} role="question" />
      ))}
    </Example>
  ));
}

export function LayoutPage() {
  return (
    <Example name="AdaptiveColumn">
      <View testID="column" style={{ maxWidth: layout.columnMax }}>
        <Card>
          <AppText words="gallery.column" />
          <AppText words="gallery.long" />
        </Card>
      </View>
    </Example>
  );
}
