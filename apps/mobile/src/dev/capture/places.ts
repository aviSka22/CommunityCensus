import type { Named, PlaceLists, PlaceRow } from '@/services/places/types';

/** Rows of the synthetic list, for the pictures: the longest names that it has are among them. */
const named = (en: string, kn: string): Named => ({ id: en, names: { en, kn } });

const MYSURU = named('Mysuru', 'ಮೈಸೂರು');
const URBAN = named('Bengaluru Urban', 'ಬೆಂಗಳೂರು ನಗರ');
const KOTE = named('Heggadadevanakote (H.D. Kote)', 'ಹೆಗ್ಗಡದೇವನಕೋಟೆ (ಎಚ್.ಡಿ. ಕೋಟೆ)');
const SURYA = named('Sample Surya', 'ಮಾದರಿ ಸೂರ್ಯ');
const MUTTU = named('Sample Muttu', 'ಮಾದರಿ ಮುತ್ತು');

const village = (
  hobli: Named,
  en: string,
  kn: string,
  level: PlaceRow['level'] = 'village',
): PlaceRow => ({
  ...named(en, kn),
  ...{ level, hobli, taluk: KOTE, district: MYSURU, isRetired: false },
});
const taluk = (district: Named, place: Named): PlaceRow => ({
  ...place,
  ...{ level: 'taluk', hobli: null, taluk: null, district, isRetired: false },
});

/** The longest name of all, in the taluk with the longest one. */
export const LONG_VILLAGE = village(
  MUTTU,
  'Kelagina Malligekatte-Malligepura',
  'ಕೆಳಗಿನ ಮಲ್ಲಿಗೆಕಟ್ಟೆ-ಮಲ್ಲಿಗೆಪುರ',
);
/** What is left of that place where the village is not offered any more. */
export const ITS_HOBLI: PlaceRow = {
  ...MUTTU,
  ...{ level: 'hobli', hobli: null, taluk: KOTE, district: MYSURU, isRetired: false },
};
export const VILLAGES: readonly PlaceRow[] = [
  village(SURYA, 'Bevinakere', 'ಬೇವಿನಕೆರೆ'),
  village(SURYA, 'Bhattagudda', 'ಭತ್ತಗುಡ್ಡ'),
  village(MUTTU, 'Bhattakatte', 'ಭತ್ತಕಟ್ಟೆ'),
  village(SURYA, 'Chikka Chandrapalya', 'ಚಿಕ್ಕ ಚಂದ್ರಪಾಳ್ಯ'),
  village(SURYA, 'Chikka Kabbudoddi', 'ಚಿಕ್ಕ ಕಬ್ಬುದೊಡ್ಡಿ'),
  village(MUTTU, 'Hosa Bidirukote', 'ಹೊಸ ಬಿದಿರುಕೋಟೆ'),
  LONG_VILLAGE,
  village(MUTTU, 'Ward 5 Parijatakoppa', 'ವಾರ್ಡ್ 5 ಪಾರಿಜಾತಕೊಪ್ಪ', 'ward'),
];

export const TALUKS: readonly PlaceRow[] = [
  taluk(URBAN, named('Bengaluru East', 'ಬೆಂಗಳೂರು ಪೂರ್ವ')),
  taluk(URBAN, named('Bengaluru North', 'ಬೆಂಗಳೂರು ಉತ್ತರ')),
  taluk(MYSURU, KOTE),
];

/** A list that finds these whatever is typed, and what was chosen of them before. */
export const listsOf = (
  places: readonly PlaceRow[],
  recent: readonly PlaceRow[] = [],
  isCut = false,
): PlaceLists => ({
  search: () => Promise.resolve({ places, isCut }),
  recent: () => Promise.resolve(recent),
});
