import type { Language, TextKey, Words } from '@/i18n';
import type { Level, PlaceRow } from '@/services/places/types';

export const LABEL: Readonly<Record<Level, TextKey>> = {
  district: 'glossary.district',
  taluk: 'glossary.taluk',
  hobli: 'glossary.hobli',
  village: 'place.village_or_ward',
};

/**
 * What a place is and what it lies in. Many villages share a name, and two taluks are called the
 * same as a district.
 */
export function parentLine({ level, district, taluk, hobli }: PlaceRow, language: Language): Words {
  const within = (key: TextKey): Words => ({
    key,
    values: {
      district: district?.names[language] ?? '',
      taluk: taluk?.names[language] ?? '',
      hobli: hobli?.names[language] ?? '',
    },
  });
  if (level === 'village' || level === 'ward') return within('place.in_hobli');
  if (level === 'hobli') return within('place.in_taluk');
  if (level === 'taluk') return within('place.in_district');
  return 'glossary.district';
}
