import { useRef, useState } from 'react';

import { SearchPicker, type PickerOption } from '@/design-system/components/choices/SearchPicker';
import { ErrorState } from '@/design-system/states/ErrorState';
import { LoadingState } from '@/design-system/states/LoadingState';
import { useLanguage, type Words } from '@/i18n';
import { namedIn } from '@/services/places/place';
import type { Found, Level, PlaceLists, PlaceRow } from '@/services/places/types';

import { LABEL, parentLine } from './words';

export interface PlacePickerProps {
  readonly level: Level;
  /** What the page has so far: the place of this row, or one that lies above or below it. */
  readonly chosen: PlaceRow | null;
  readonly onChoose: (place: PlaceRow) => void;
  readonly lists: PlaceLists;
  readonly error?: Words;
  /** For the pictures. */
  readonly startOpen?: boolean;
}

/**
 * Where a list looks. What is not in the list of the row above is still found by its name: the
 * taluk in another district, and the village in another hobli of its taluk.
 */
function whereOf(level: Level, typed: string, chosen: PlaceRow | null) {
  const isAll = typed.trim() === '';
  if (level === 'district') return {};
  if (level === 'taluk') return { within: isAll ? namedIn(chosen, 'district')?.id : undefined };
  const taluk = namedIn(chosen, 'taluk');
  if (taluk === null) return null;
  // A hobli is chosen by itself only to make this list shorter.
  const isShorter = level === 'village' && isAll && chosen?.level === 'hobli';
  return { within: isShorter ? chosen.id : taluk.id };
}

interface Listed extends Found {
  readonly recent: readonly PlaceRow[];
}
const NOTHING: Listed = { places: [], isCut: false, recent: [] };

/** One row of the Place page, and the list that opens from it. */
export function PlacePicker({
  level,
  chosen,
  onChoose,
  lists,
  error,
  startOpen,
}: PlacePickerProps) {
  const language = useLanguage();
  /** Of what is chosen now. It is asked anew each time that the list is opened. */
  const [shown, setShown] = useState<{
    readonly of: PlaceRow | null;
    readonly listed: Listed | 'failed';
  } | null>(null);
  const asked = useRef({ typed: '' });

  async function listOf(typed: string): Promise<Listed> {
    const where = whereOf(level, typed, chosen);
    if (where === null) return NOTHING;
    const taluk = level === 'village' && typed === '' ? namedIn(chosen, 'taluk') : null;
    const [found, recent] = await Promise.all([
      lists.search(typed, { level, language, ...where }),
      taluk === null ? [] : lists.recent(taluk.id),
    ]);
    return { ...found, recent };
  }
  async function search(typed: string): Promise<void> {
    const mine = { typed };
    asked.current = mine;
    const listed = await listOf(typed).catch(() => 'failed' as const);
    // An answer that comes after a newer question was asked is no answer to that one.
    if (asked.current === mine) setShown({ of: chosen, listed });
  }

  const listed = shown?.of === chosen ? shown.listed : 'reading';
  const { places, recent, isCut } = typeof listed === 'string' ? NOTHING : listed;
  const asOption = (place: PlaceRow): PickerOption<string> => ({
    id: place.id,
    words: { text: place.names[language] },
    detail: parentLine(place, language),
  });
  const named = namedIn(chosen, level);
  const hasNoTaluk = whereOf(level, '', chosen) === null;

  return (
    <SearchPicker
      label={LABEL[level]}
      required={level !== 'hobli'}
      error={error}
      value={named && { id: named.id, words: { text: named.names[language] } }}
      onChange={({ id }) => {
        const place = [...recent, ...places].find((one) => one.id === id);
        // The one that stands there already is no change, and what lies in it stays.
        if (place !== undefined && id !== named?.id) onChoose(place);
      }}
      onSearch={(typed) => void search(typed)}
      found={places.map(asOption)}
      recent={recent.map(asOption)}
      nothing={hasNoTaluk ? 'place.taluk_first' : undefined}
      below={
        isCut
          ? { key: 'place.cut', values: { number: String(places.length) } }
          : level === 'village' && !hasNoTaluk
            ? 'place.no_village'
            : undefined
      }
      instead={
        listed === 'reading' ? (
          <LoadingState rows={6} />
        ) : listed === 'failed' ? (
          <ErrorState
            what="place.not_opened"
            keptSafe="place.not_opened_safe"
            onRetry={() => {
              setShown(null);
              void search(asked.current.typed);
            }}
          />
        ) : undefined
      }
      startOpen={startOpen}
      testID={`place-${level}`}
    />
  );
}
