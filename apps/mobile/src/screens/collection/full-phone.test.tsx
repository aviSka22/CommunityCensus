import { screen } from '@testing-library/react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { answer, openForm, press, setFull, write } from '@/dev/form-on-phone';
import type { Collection, Page } from '@/services/collection';
import { familyOf } from '@/services/collection/testing';
import { LEVELS, list } from '@/services/places';
import { openStoreOn, rowsIn } from '@/services/record-store/testing';

jest.mock('expo-router', () => ({
  useRouter: () => ({ dismissTo: () => undefined }),
  usePreventRemove: () => undefined,
}));
jest.mock('expo-network', () => ({
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: () => Promise.resolve({ isConnected: true }),
}));

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

/** What the app would find in the file if it were ended now. */
async function draftsOn({ phone }: Pick<Awaited<ReturnType<typeof openForm>>, 'phone'>) {
  const { member } = await openStoreOn(phone.twin());
  const rows = await rowsIn(member, 'draft');
  await member.database.close();
  return rows;
}

/** The first place of the list, from the district down to the village. */
async function choosePlace() {
  let parent: string | null = null;
  for (const level of LEVELS) {
    const [first] = list(level, parent);
    parent = first?.id ?? '';
    await press(`place-${level}`);
    await press(`choice-${parent}`);
  }
}

const EARLIER =
  /^This phone is full\.Your earlier answers are safe\. Free some space and try again\./;
const AS_DRAFT =
  /^This phone is full\.Your answers are kept as a draft\. Free some space and try again\./;

/** One thing that a member does on each page, and what the page says when it cannot be kept. */
const ACTS: readonly [Page, (flow: Collection) => Promise<void>, RegExp][] = [
  ['meeting', () => press('choice-no'), EARLIER],
  ['consent', () => answer('consent_count', 'yes'), EARLIER],
  ['place', choosePlace, EARLIER],
  ['household', () => write('field-mobile', '0123456789'), EARLIER],
  ['members', () => press('add-person'), EARLIER],
  ['respondent', (flow) => answer('respondent', flow.state().persons[1]?.id ?? ''), EARLIER],
  ['review', () => press('save'), AS_DRAFT],
];

it.each(ACTS)(
  'a full phone is told on the page "%s", and the draft is byte for byte as it was',
  async (page, act, words) => {
    const app = await openForm({ at: page, family: familyOf(2) });
    const before = await draftsOn(app);
    expect(before).toHaveLength(1);
    setFull(app.phone, true);
    await act(app.flow);
    expect(screen.getByTestId('state-error')).toHaveTextContent(words);
    expect(await draftsOn(app)).toEqual(before);

    // With room again, nothing has to be answered twice.
    setFull(app.phone, false);
    await press('retry');
    expect(screen.queryByTestId('state-error')).toBeNull();
    expect(await draftsOn(app)).not.toEqual(before);
  },
);
