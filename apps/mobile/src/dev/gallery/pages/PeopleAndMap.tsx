import { StyleSheet, View } from 'react-native';

import { AreaShapes, type AreaShape } from '@/design-system/components/map/AreaShapes';
import { Legend } from '@/design-system/components/map/Legend';
import type { AreaMark } from '@/design-system/components/map/patterns';
import { PhotoOrInitials } from '@/design-system/components/people/PhotoOrInitials';
import { space } from '@/design-system/tokens';
import { useLanguage, type Words } from '@/i18n';

import { Example, Kept } from '../Example';
import { heads, nameOf } from '../family';

/** A plain square of one colour, 8 by 8. No photograph of anyone is in the repository. */
const SAMPLE_PHOTO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAIAQMAAAD+wSzIAAAAA1BMVEULT4rRo+vPAAAAC0lEQVR42mNgQAUAABAAAaoZ+IIAAAAASUVORK5CYII=';

export function PeoplePage() {
  const language = useLanguage();
  return (
    <Example name="PhotoOrInitials">
      <View style={styles.people}>
        {heads.map((person) => (
          <PhotoOrInitials key={person.en} name={nameOf(person, language)} />
        ))}
        <PhotoOrInitials name={nameOf(heads[0], language)} photo={SAMPLE_PHOTO} />
      </View>
    </Example>
  );
}

/** Shapes made up here. They are no places: the real boundaries come with S36. */
const SHAPES: readonly { path: string; mark: AreaMark }[] = [
  { path: 'M0 0H100V90L60 110 0 90Z', mark: { pattern: 'plain', tone: 'brand' } },
  { path: 'M100 0H200V80L150 100 100 90Z', mark: { pattern: 'dots', tone: 'brand' } },
  { path: 'M200 0H300V100L240 110 200 80Z', mark: { pattern: 'lines', tone: 'brand' } },
  { path: 'M0 90 60 110 100 90V200H0Z', mark: { pattern: 'counterLines', tone: 'waiting' } },
  { path: 'M100 90 150 100 200 80V200H100Z', mark: { pattern: 'crossed', tone: 'waiting' } },
  { path: 'M200 80 240 110 300 100V200H200Z', mark: { pattern: 'filled', tone: 'success' } },
];
const areaName = (at: number): Words => ({
  key: 'gallery.area',
  values: { number: String(at + 1) },
});
const AREAS: readonly AreaShape[] = SHAPES.map((shape, at) => ({ id: String(at + 1), ...shape }));

export function MapPage() {
  return (
    <>
      <Example name="AreaShapes">
        <Kept<string | undefined> first="2">
          {(selected, select) => (
            <AreaShapes
              name="gallery.map_name"
              areas={AREAS}
              width={300}
              height={200}
              selected={selected}
              onSelect={select}
            />
          )}
        </Kept>
      </Example>
      <Example name="Legend">
        <Legend items={SHAPES.map(({ mark }, at) => ({ mark, words: areaName(at) }))} />
      </Example>
    </>
  );
}

const styles = StyleSheet.create({
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
});
