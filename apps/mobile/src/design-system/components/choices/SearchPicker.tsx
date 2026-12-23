import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { FlatList, Modal, StyleSheet, View, type FlatListInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { Question, type QuestionProps } from '../../base/Question';
import { AdaptiveColumn } from '../../layout/AdaptiveColumn';
import { useAppearance } from '../../theme/appearance';
import { size, space } from '../../tokens';
import { TextField } from '../entry/TextField';
import { TopBar } from '../structure/TopBar';
import { ChoiceRow, type Option } from './ChoiceRow';
import { ChosenField } from './ChosenField';

/** However long the list is, the phone holds no more rows of it at a time (S14). */
export const MOST_MOUNTED = 30;
/** The first rows stay mounted wherever a longer list stands, and these fill a phone. */
const FIRST_ROWS = 8;
/** One row reaches over the edge at each end. */
const ROWS_OVER_THE_EDGE = 2;
const LOWEST_ROW = size.choiceRow + size.touchGap;
/** The window of a list is told in heights of what is in sight, which is always mounted. */
const windowIn = (height: number) =>
  Math.max(1, ((MOST_MOUNTED - FIRST_ROWS - ROWS_OVER_THE_EDGE) * LOWEST_ROW) / height);

export interface PickerOption<Id extends string> extends Option<Id> {
  /** Under the words: what tells it from another one that is called the same. */
  readonly detail?: Words;
}

export interface SearchPickerProps<Id extends string> extends QuestionProps {
  readonly value: Option<Id> | null;
  readonly onChange: (option: PickerOption<Id>) => void;
  /**
   * Told that nothing is typed when the list opens, and then every change of it. The caller
   * searches, and gives `found` in return.
   */
  readonly onSearch: (typed: string) => void;
  readonly found: readonly PickerOption<Id>[];
  /** Shown first while nothing is typed. */
  readonly recent?: readonly PickerOption<Id>[];
  /** Said where the list is empty. The usual words ask for fewer letters. */
  readonly nothing?: Words;
  /** Said under the list, for whoever has not found it there. */
  readonly below?: Words;
  /** Stands in place of the list, which is still being read or could not be. */
  readonly instead?: ReactNode;
  /** For a screen whose one purpose is this choice. */
  readonly startOpen?: boolean;
  readonly testID?: string;
}

type Line<Id extends string> =
  | { readonly kind: 'heading'; readonly id: string; readonly words: Words }
  | { readonly kind: 'option'; readonly id: string; readonly option: PickerOption<Id> };

function linesOf<Id extends string>(
  found: readonly PickerOption<Id>[],
  recent: readonly PickerOption<Id>[],
): Line<Id>[] {
  const options = (from: string, list: readonly PickerOption<Id>[]) =>
    list.map((option) => ({ kind: 'option' as const, id: `${from}-${option.id}`, option }));
  if (recent.length === 0) return options('found', found);
  return [
    { kind: 'heading', id: 'recent', words: 'picker.recent' },
    ...options('recent', recent),
    { kind: 'heading', id: 'all', words: 'picker.all' },
    ...options('found', found),
  ];
}

const Row = ({ children }: { readonly children: ReactNode }) => (
  <AdaptiveColumn>
    <View style={styles.line}>{children}</View>
  </AdaptiveColumn>
);

/** For a list longer than seven: opens over the whole screen, with the search on top. */
export function SearchPicker<Id extends string>({
  value,
  onChange,
  onSearch,
  found,
  recent = [],
  nothing = 'picker.nothing',
  below,
  instead,
  startOpen = false,
  testID,
  ...question
}: SearchPickerProps<Id>) {
  const { color } = useAppearance();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(startOpen);
  const [typed, setTyped] = useState('');
  const [windowSize, setWindowSize] = useState(1);
  const list = useRef<FlatListInstance>(null);
  const lines = instead === undefined ? linesOf(found, typed === '' ? recent : []) : [];

  function search(text: string) {
    setTyped(text);
    onSearch(text);
    // What fits best stands first, and the list may have been moved to look through the others.
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }
  const begin = useEffectEvent(() => {
    if (startOpen) onSearch('');
  });
  useEffect(() => begin(), []);
  const close = () => setOpen(false);

  return (
    <Question {...question}>
      <ChosenField
        label={question.label}
        chosen={value?.words}
        onPress={() => {
          setOpen(true);
          search('');
        }}
        testID={testID}
      />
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
            ref={list}
            data={lines}
            keyExtractor={(line) => line.id}
            initialNumToRender={lines.length > MOST_MOUNTED ? FIRST_ROWS : undefined}
            windowSize={windowSize}
            onLayout={({ nativeEvent }) => setWindowSize(windowIn(nativeEvent.layout.height))}
            keyboardShouldPersistTaps="handled"
            // The keyboard covers the end of the list, and is in the way of whoever moves it.
            keyboardDismissMode="on-drag"
            testID="picker-list"
            contentContainerStyle={{ paddingBottom: insets.bottom + space.lg }}
            ListEmptyComponent={
              <Row>
                {instead ?? <AppText words={nothing} live="polite" testID="picker-nothing" />}
              </Row>
            }
            ListFooterComponent={
              below === undefined || instead !== undefined ? undefined : (
                <Row>
                  <AppText words={below} testID="picker-below" />
                </Row>
              )
            }
            renderItem={({ item }) => (
              <Row>
                {item.kind === 'heading' ? (
                  <AppText words={item.words} role="labelStrong" header />
                ) : (
                  <ChoiceRow
                    words={item.option.words}
                    detail={item.option.detail}
                    marked={item.option.id === value?.id}
                    testID={`choice-${item.option.id}`}
                    onPress={() => {
                      onChange(item.option);
                      close();
                    }}
                  />
                )}
              </Row>
            )}
          />
        </View>
      </Modal>
    </Question>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  line: { paddingTop: size.touchGap },
});
