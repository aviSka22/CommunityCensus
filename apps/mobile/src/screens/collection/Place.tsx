import { useState } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { SecondaryButton } from '@/design-system/components/actions/buttons';
import { SearchPicker } from '@/design-system/components/choices/SearchPicker';
import { Card } from '@/design-system/components/structure/Card';
import { InSight } from '@/design-system/components/structure/InSight';
import { Questions } from '@/design-system/components/structure/Questions';
import { useLanguage, type Language, type TextKey } from '@/i18n';
import { PLACE } from '@/services/collection';
import { find, LEVELS, list, type Level, type NamedPlace, type Place } from '@/services/places';

import { StepPage, type StepProps } from './StepPage';

const LABEL: Readonly<Record<Level, TextKey>> = {
  district: 'glossary.district',
  taluk: 'glossary.taluk',
  hobli: 'glossary.hobli',
  village: 'glossary.village',
};

/** What a village lies in. */
const OUTER = LEVELS.filter((level) => level !== 'village');

type Picked = Readonly<Partial<Record<Level, NamedPlace>>>;

const pickedOf = (place: Place | null): Picked =>
  Object.fromEntries(
    LEVELS.map((level) => [level, place === null ? undefined : find(place[`${level}_id`])]),
  );

function asPlace({ district, taluk, hobli, village }: Picked): Place | null {
  if (!district || !taluk || !hobli || !village) return null;
  return {
    district_id: district.id,
    taluk_id: taluk.id,
    hobli_id: hobli.id,
    village_id: village.id,
  };
}

/** Searched in both languages: a member may know the name in the other one. */
const matches = ({ names }: NamedPlace, typed: string): boolean =>
  Object.values(names).some((name) => name.toLowerCase().includes(typed.trim().toLowerCase()));

/** Village first, then what it lies in. */
export const placeLine = (
  place: Place,
  language: Language,
  levels: readonly Level[] = LEVELS,
): string =>
  levels
    .toReversed()
    .flatMap((level) => find(place[`${level}_id`])?.names[language] ?? [])
    .join(', ');

interface PickersProps {
  readonly start: Place | null;
  readonly isMissing: boolean;
  /** Null until the last level is chosen again. */
  readonly onPlace: (place: Place | null) => void;
}

/** One picker for each level. What lies inside another place goes when that one changes. */
function Pickers({ start, isMissing, onPlace }: PickersProps) {
  const language = useLanguage();
  const [picked, setPicked] = useState<Picked>(() => pickedOf(start));
  const [typed, setTyped] = useState('');

  function pick(level: Level, id: string) {
    const above = LEVELS.slice(0, LEVELS.indexOf(level));
    const now: Picked = {
      ...Object.fromEntries(above.map((one) => [one, picked[one]])),
      [level]: find(id) ?? undefined,
    };
    setPicked(now);
    onPlace(asPlace(now));
  }
  const firstEmpty = LEVELS.find((level) => picked[level] === undefined);

  const pickers = LEVELS.map((level, at) => {
    const outer = LEVELS[at - 1];
    const parent = outer === undefined ? null : picked[outer];
    const inside = parent === undefined ? [] : list(level, parent?.id ?? null);
    const chosen = picked[level];
    const asOption = ({ id, names }: NamedPlace) => ({ id, words: { text: names[language] } });
    return (
      <SearchPicker
        key={level}
        label={LABEL[level]}
        required
        value={chosen === undefined ? null : asOption(chosen)}
        found={inside.filter((place) => matches(place, typed)).map(asOption)}
        nothing={parent === undefined ? 'place.choose_above' : undefined}
        onSearch={setTyped}
        onChange={({ id }) => pick(level, id)}
        error={isMissing && level === firstEmpty ? 'place.missing' : undefined}
        testID={`place-${level}`}
      />
    );
  });
  return <Questions>{pickers}</Questions>;
}

export interface PlaceChoiceProps {
  /** The one that stands, or null while there is none. */
  readonly place: Place | null;
  /** The member wanted to go on without one. */
  readonly isMissing: boolean;
  /** Null while a new place is only half chosen: the old one must not stand in for it. */
  readonly onPlace: (place: Place | null) => void;
}

/** A place with Change beside it, or what it is chosen with. No other page asks for one its own way. */
export function PlaceChoice({ place, isMissing, onPlace }: PlaceChoiceProps) {
  const language = useLanguage();
  const [isPicking, setPicking] = useState(false);
  const village = place === null ? null : find(place.village_id);

  function choose(chosen: Place | null) {
    setPicking(chosen === null);
    onPlace(chosen);
  }
  if (place === null || village === null || isPicking) {
    return <Pickers start={place} isMissing={isMissing} onPlace={choose} />;
  }
  return (
    <Card>
      <AppText words={{ text: village.names[language] }} role="heading" testID="village" />
      <AppText words={{ text: placeLine(place, language, OUTER) }} />
      <SecondaryButton
        words="glossary.change"
        icon="edit"
        onPress={() => setPicking(true)}
        testID="change-place"
      />
    </Card>
  );
}

/** The place of the last household stands here already. */
export function PlaceView(props: StepProps) {
  const { place, look, problems } = props.form;
  return (
    <StepPage {...props} title="place.title">
      <InSight look={look?.at === PLACE ? look : null}>
        <PlaceChoice
          place={place}
          isMissing={problems.some(({ question }) => question === PLACE)}
          onPlace={props.flow.choosePlace}
        />
      </InSight>
    </StepPage>
  );
}
