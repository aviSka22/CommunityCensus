import { useState } from 'react';
import { FlatList, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { Question, type QuestionProps } from '../../base/Question';
import { ANYWHERE, onceForTwo } from '../../base/second-tap';
import { AdaptiveColumn } from '../../layout/AdaptiveColumn';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';
import { TextField } from '../entry/TextField';
import { TopBar } from '../structure/TopBar';
import { ChoiceRow, type Option } from './ChoiceRow';

export interface SearchPickerProps<Id extends string> extends QuestionProps {
  readonly value: Option<Id> | null;
  readonly onChange: (option: Option<Id>) => void;
  /** Told every change of what is typed. The caller searches, and gives `found` in return. */
  readonly onSearch: (typed: string) => void;
  readonly found: readonly Option<Id>[];
  /** Shown first while nothing is typed. */
  readonly recent?: readonly Option<Id>[];
  /** Said where the list is empty. The usual words ask for fewer letters. */
  readonly nothing?: Words;
  /** For a screen whose one purpose is this choice. */
  readonly startOpen?: boolean;
  readonly testID?: string;
}

type Line<Id extends string> =
  | { readonly kind: 'heading'; readonly id: string; readonly words: Words }
  | { readonly kind: 'option'; readonly id: string; readonly option: Option<Id> };

function linesOf<Id extends string>(
  found: readonly Option<Id>[],
  recent: readonly Option<Id>[],
): Line<Id>[] {
  const options = (from: string, list: readonly Option<Id>[]) =>
    list.map((option) => ({ kind: 'option' as const, id: `${from}-${option.id}`, option }));
  if (recent.length === 0) return options('found', found);
  return [
    { kind: 'heading', id: 'recent', words: 'picker.recent' },
    ...options('recent', recent),
    { kind: 'heading', id: 'all', words: 'picker.all' },
    ...options('found', found),
  ];
}

/** For a list longer than seven: opens over the whole screen, with the search on top. */
export function SearchPicker<Id extends string>({
  value,
  onChange,
  onSearch,
  found,
  recent = [],
  nothing = 'picker.nothing',
  startOpen = false,
  testID,
  ...question
}: SearchPickerProps<Id>) {
  const { color } = useAppearance();
  const spoken = useSpoken();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(startOpen);
  const [typed, setTyped] = useState('');

  function search(text: string) {
    setTyped(text);
    onSearch(text);
  }
  function close() {
    setOpen(false);
    search('');
  }

  return (
    <Question {...question}>
      <AppPressable
        name={spoken(question.label, value?.words)}
        onPress={onceForTwo(() => setOpen(true), ANYWHERE)}
        testID={testID}
        style={[styles.field, { borderColor: color.border }]}
      >
        <View style={styles.inside}>
          <View style={styles.words}>
            <AppText
              words={value?.words ?? 'picker.choose'}
              role="question"
              tone={value === null ? 'textSecondary' : 'text'}
            />
          </View>
          <Icon name="unfold" tone="textSecondary" />
        </View>
      </AppPressable>
      <Modal
        visible={open}
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={close}
      >
        <View style={[styles.page, { backgroundColor: color.background, paddingTop: insets.top }]}>
          <TopBar title={question.label} onBack={close} />
          <AdaptiveColumn>
            <TextField
              label="picker.search"
              value={typed}
              onChange={search}
              kind="name"
              testID="picker-search"
            />
          </AdaptiveColumn>
          <FlatList
            data={linesOf(found, typed === '' ? recent : [])}
            keyExtractor={(line) => line.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + space.lg }}
            ListEmptyComponent={
              <AdaptiveColumn>
                <View style={styles.line}>
                  <AppText words={nothing} live="polite" />
                </View>
              </AdaptiveColumn>
            }
            renderItem={({ item }) => (
              <AdaptiveColumn>
                <View style={styles.line}>
                  {item.kind === 'heading' ? (
                    <AppText words={item.words} role="labelStrong" header />
                  ) : (
                    <ChoiceRow
                      words={item.option.words}
                      marked={item.option.id === value?.id}
                      testID={`choice-${item.option.id}`}
                      onPress={() => {
                        onChange(item.option);
                        close();
                      }}
                    />
                  )}
                </View>
              </AdaptiveColumn>
            )}
          />
        </View>
      </Modal>
    </Question>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: size.choiceRow,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  words: { flex: 1 },
  page: { flex: 1 },
  line: { paddingTop: size.touchGap },
});
