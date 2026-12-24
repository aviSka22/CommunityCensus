/** @jest-environment node */
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { addressOf, nameOf, PROFILES, verdict, type Shot } from './cells';
import { formPages, PAGES as FIXED, type Page } from './pages';

const REPOSITORY = path.resolve(__dirname, '../../../..');
const PAGES = [...FIXED, ...formPages(REPOSITORY)];
const real = PAGES.filter((page) => page.planted === undefined);
/** All but the first of each page, which is what the page is there for. */
const otherStates = real.flatMap((page) => page.states.slice(1));

describe('the pages of a form', () => {
  const FORMS = 'data/reference/forms';
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'forms-'));
    mkdirSync(path.join(root, FORMS), { recursive: true });
    cpSync(path.join(REPOSITORY, FORMS), path.join(root, FORMS), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true }));
  const fixtures = () => formPages(root).map(({ fixture }) => fixture);

  it('are its steps that ask something, and its lists', () => {
    expect(fixtures()).toEqual([
      'form-v0001-consent',
      'form-v0001-household',
      'form-v0001-members',
      'form-v0001-options',
    ]);
  });

  it('are there for a new version with no other change, on the usual and on the smallest phone', () => {
    const before = fixtures();
    writeFileSync(
      path.join(root, FORMS, 'form-v0002.json'),
      JSON.stringify({ questions: [{ scope: 'household' }, { scope: 'member' }] }),
    );
    const added = ['household', 'members', 'options'].map((page) => `form-v0002-${page}`);
    expect(fixtures()).toEqual([...before, ...added]);
    for (const [profile, cells] of [
      [PROFILES.phone, 16],
      [PROFILES.small, 2],
      [PROFILES.look, 2],
    ] as const) {
      const shots = profile.shots(formPages(root)).map(({ page }) => page.fixture);
      for (const page of added) expect(shots.filter((one) => one === page)).toHaveLength(cells);
    }
  });
});

describe('the cells', () => {
  it('are 16 for every page, and one more for every other state', () => {
    const shots = PROFILES.phone.shots(PAGES);
    expect(shots).toHaveLength(2 + real.length * 16 + otherStates.length);
    expect(new Set(shots.map(nameOf)).size).toBe(shots.length);
    for (const page of real) {
      const first = shots.filter((shot) => shot.page === page && shot.state === page.states[0]);
      expect(first.filter(({ phoneScale }) => phoneScale === 1)).toHaveLength(12);
      expect(first.filter(({ phoneScale }) => phoneScale === 2)).toHaveLength(4);
    }
    const others = shots.filter(({ page, state }) => state !== page.states[0]).map(nameOf);
    expect(others).toEqual(
      real.flatMap(({ screen, fixture, states }) =>
        states.slice(1).map((state) => `${screen}.${state}.${fixture}.kn.light.extraLarge.100`),
      ),
    );
    for (const state of ['loading', 'empty', 'error', 'offline', 'too_old']) {
      expect(others).toContain(`sample.${state}.default.kn.light.extraLarge.100`);
    }
  });

  it.each(Object.entries(PROFILES))(
    'of the profile %s show no page in a state that is not its own',
    (_, { shots }) => {
      // Shown as ready, a page that is there for what went wrong is another page.
      const wrong = shots(PAGES).filter(({ page, state }) => !page.states.includes(state));
      expect(wrong.map(nameOf)).toEqual([]);
    },
  );

  it('take a leaders’ page on the small phone, and no other page of the app', () => {
    const page = (screen: string, leaders: boolean): Page => ({
      screen,
      states: ['ready'],
      fixture: 'default',
      leaders,
    });
    const shots = PROFILES.small.shots([page('members', true), page('drafts', false)]);
    expect(shots.map(nameOf)).toEqual(['members.ready.default.kn.light.extraLarge.100']);
  });

  it('take each page without a network on the small phone, at 200 percent', () => {
    const [onSmall, onTablet] = [PROFILES.small, PROFILES.tablet].map((profile) =>
      profile
        .shots(PAGES)
        .filter(({ state }) => state === 'offline')
        .map(nameOf),
    );
    expect(onSmall).toEqual(
      real
        .filter(({ states }) => states.includes('offline'))
        .map(({ screen, fixture }) => `${screen}.offline.${fixture}.kn.light.extraLarge.200`),
    );
    expect(onSmall).toContain('saved.offline.default.kn.light.extraLarge.200');
    expect(onTablet).toEqual([]);
  });

  it('cover the gallery in both languages on the small phone and the tablet', () => {
    const gallery = real.filter(({ screen }) => screen.startsWith('gallery-'));
    for (const profile of [PROFILES.small, PROFILES.tablet]) {
      const names = profile.shots(PAGES).map(nameOf);
      for (const { screen } of gallery) {
        expect(names).toContain(`${screen}.ready.default.kn.light.extraLarge.100`);
        expect(names).toContain(`${screen}.ready.default.en.light.extraLarge.100`);
      }
    }
  });

  it('take what a stage has marked in both languages on the small phone and the tablet', () => {
    const marked = real.filter(({ everywhere }) => everywhere === true);
    // S13: the notice, a No and its village, the unfinished households, and both questions there.
    expect(marked.map(({ screen, fixture }) => `${screen} ${fixture}`)).toEqual([
      'home declined',
      'consent new',
      ...['declined remembered', 'declined new'],
      ...['drafts many', 'drafts discard', 'drafts discard-nameless'],
    ]);
    const cells = marked.flatMap(({ screen, fixture }) =>
      ['kn', 'en'].map((language) => `${screen}.ready.${fixture}.${language}.light.extraLarge.100`),
    );
    for (const profile of [PROFILES.small, PROFILES.tablet]) {
      const names = profile.shots(PAGES).map(nameOf);
      expect(names).toEqual(expect.arrayContaining(cells));
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('give what the session looks at: Kannada, Light, at Normal and at 200 percent', () => {
    // Only these pages are followed to their end: with the others it would take hours.
    const followed = Object.values(PROFILES).filter((profile) => 'toTheEnd' in profile);
    expect(followed).toEqual([PROFILES.look]);
    const names = PROFILES.look.shots(PAGES).map(nameOf);
    expect(names).toHaveLength(real.length * 2);
    expect(names).toContain('sample.ready.default.kn.light.normal.100');
    expect(names).toContain('sample.ready.default.kn.light.extraLarge.200');
    // A page that is there for what went wrong or for nothing yet is seen so, and not as ready.
    expect(names).toContain('review.error.full.kn.light.normal.100');
    expect(names).toContain('review.error.full.kn.light.extraLarge.200');
    expect(names).toContain('home.empty.none.kn.light.extraLarge.200');
    expect(names).toContain('home.error.unread.kn.light.extraLarge.200');
    expect(names).toContain('place-picker.empty.nothing.kn.light.extraLarge.200');
  });

  it('use displays of 411, 320, 800 and 360 points', () => {
    const widths = Object.values(PROFILES).map(({ display }) =>
      Math.floor((display.width * 160) / display.density),
    );
    expect(widths).toEqual([411, 320, 800, 360]);
    const { height, density } = PROFILES.small.display;
    expect((height * 160) / density).toBe(568);
  });
});

describe('the verdict', () => {
  const shot = (page: Page | undefined): Shot => ({
    page: page as Page,
    state: 'ready',
    language: 'kn',
    theme: 'light',
    textSize: 'normal',
    phoneScale: 1,
  });
  const plain = shot(real[0]);
  const planted = shot(PAGES.find((page) => page.screen === 'planted'));
  const longWord = shot(PAGES.find((page) => page.fixture === 'form-long-word-household'));

  it('names each count that is not 0', () => {
    expect(verdict(plain, [0, 0, 0, 0, 0])).toBeNull();
    expect(verdict(plain, [2, 0, 1, 0, 0])).toBe('clipped 2, broken 1');
    expect(verdict(plain, [0, 1, 0, 3, 1])).toBe('small 1, missing 3, astray 1');
  });

  it('fails a line that it cannot read', () => {
    expect(verdict(plain, [])).toMatch(/the probe wrote/);
    expect(verdict(plain, [0, 0, 0, 0, NaN])).toMatch(/the probe wrote/);
  });

  it('fails a probe that misses a planted fault', () => {
    expect(verdict(planted, [1, 1, 1, 0, 0])).toBeNull();
    expect(verdict(planted, [0, 0, 0, 0, 0])).toMatch(/planted/);
    expect(verdict(planted, [1, 1, 0, 0, 0])).toMatch(/planted/);
    expect(verdict(longWord, [0, 0, 1, 0, 0])).toBeNull();
    expect(verdict(longWord, [0, 0, 0, 0, 0])).toMatch(/planted/);
  });

  it('comes with an address that names the whole cell', () => {
    expect(addressOf(plain, 'org.example')).toBe(
      `org.example://capture?screen=${plain.page.screen}&state=ready&fixture=default&language=kn&theme=light&textSize=normal`,
    );
  });
});

describe('the driver, with a phone that is played', () => {
  let folder = '';
  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'screens-'));
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  function run(profile: string, fault = '', patience = 1500) {
    const log = path.join(folder, 'told');
    const done = spawnSync(
      path.resolve(__dirname, '../../../../tools/phone/screens'),
      [profile, 'org.example.app', folder],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          ADB: path.join(__dirname, 'fake-adb.mjs'),
          FAKE_LOG: log,
          FAKE_FAULT: fault,
          SCREENS_FIRST_MS: `${patience}`,
          SCREENS_NEXT_MS: `${patience}`,
        },
      },
    );
    return { ...done, told: (existsSync(log) ? readFileSync(log, 'utf8') : '').trim().split('\n') };
  }

  it('takes a picture of every cell and leaves the phone as it was', () => {
    const { status, stdout, told } = run('look');
    expect(stdout).toContain(`look: ${real.length * 2} of ${real.length * 2} pages shown, 0 wrong`);
    expect(status).toBe(0);
    const names = PROFILES.look.shots(PAGES).map((shot) => `${nameOf(shot)}.png`);
    // By `fake-pages.mjs` one page has two pictures more, one never ends, one gets stuck, and one
    // moves past a part of itself.
    const more = (screen: string, last: number) =>
      Array.from(
        { length: last - 1 },
        (_, at) => `${screen}.ready.default.kn.light.extraLarge.200.${at + 2}.png`,
      );
    names.push(...more('gallery-foundations', 3), ...more('gallery-picker', 11));
    names.push(...more('gallery-records', 2), ...more('gallery-states', 3));
    expect(readdirSync(path.join(folder, 'look')).sort()).toEqual(names.sort());
    expect(stdout).toContain(
      [
        'look: 4 pages go on below the display, in 15 pictures',
        'look: 3 pages were not seen whole',
        '- gallery-picker.ready.default.kn.light.extraLarge.200: 10 more picture(s), the end in none',
        '- gallery-records.ready.default.kn.light.extraLarge.200: 1 more picture(s), the end in none',
        '- gallery-states.ready.default.kn.light.extraLarge.200: 2 more picture(s), a gap before .2',
        '',
      ].join('\n'),
    );
    // A page that ends on the display is not touched.
    const moves = told.filter((line) => line.startsWith('input motionevent'));
    expect(moves).toHaveLength(3 + 10 + 2 + 3);
    expect(told.slice(0, 2)).toEqual(['wm size 540x3840', 'wm density 240']);
    expect(told.filter((line) => line.includes('font_scale'))).toEqual([
      'settings put system font_scale 1.0',
      'settings put system font_scale 2.0',
      'settings put system font_scale 1.0',
    ]);
    expect(told.slice(-2)).toEqual(['wm size reset', 'wm density reset']);
  }, 60_000);

  it('fails, names the page and still takes the others', () => {
    const page = 'gallery-entry.ready.default.kn.light.normal.100';
    const { status, stdout } = run('look', `${page}=0 0 1 0 0`);
    expect(status).toBe(1);
    expect(stdout).toContain(
      `${real.length * 2} pages shown, 1 wrong\n- ${page}: broken 1\n    a text of 16 letters, in lines of 10,6\n`,
    );
  }, 60_000);

  /** Each time that a page was asked for, in the order in which that was. */
  const sent = (told: readonly string[], screen: string) =>
    told
      .flatMap((line) => /^am start .*'(.*)'/.exec(line)?.[1] ?? [])
      .filter((link) => {
        const { searchParams } = new URL(link);
        return searchParams.get('screen') === screen && searchParams.get('language') === 'kn';
      });

  it('fails when a page does not come to rest, and never asks for it twice', () => {
    const page = 'gallery-entry.ready.default.kn.light.extraLarge.100';
    const { status, stdout, stderr, told } = run('tablet', page);
    expect(status).toBe(1);
    expect(stdout).toMatch(/tablet: (\d+) of (?!\1)\d+ pages shown, 1 wrong/);
    expect(stdout).toContain(`${page}: did not show`);
    const links = sent(told, 'gallery-entry');
    expect(links).toHaveLength(1);
    const number = new URL(`${links[0]}`).searchParams.get('n');
    expect(stderr).toContain(
      `\nopened ${number}\nrestless ${page} 300 0 0 0\nOn the screen: fill probe-page\n`,
    );
    expect(stdout).toMatch(/\n0 of \d+ addresses were sent twice/);
    expect(stdout.split(' answers did not come at once')[1]).toContain(`\n- ${links[0]}\n`);
  }, 60_000);

  it.each([
    ['an address lost', 0, 2],
    ['every address lost', 1, 2],
    ['the counts lost', 0, 1],
    ['every line lost', 0, 1],
    // Sent again they would pass, and nobody would know.
    ['a crash', 1, 1],
    ['a signal', 1, 1],
  ])(
    'with %s it ends with %i, has asked for the page %i times, and tells of it',
    (what, ends, times) => {
      const page = 'gallery-entry.ready.default.kn.light.extraLarge.100';
      const { status, stdout, told } = run('tablet', `${page}=${what}`);
      expect(status).toBe(ends);
      expect(stdout.includes(`${page}: did not show`)).toBe(ends === 1);
      const links = sent(told, 'gallery-entry');
      expect(links).toHaveLength(times);
      expect(new Set(links).size).toBe(1);
      expect(stdout).toMatch(times === 2 ? /\n1 of \d+ addresses/ : /\n0 of \d+ addresses/);
      expect(stdout).toContain(`\n- ${links[0]}\n`);
    },
    60_000,
  );

  it('tells of nothing where a page took its time, and had already said again that it opened', () => {
    const page = 'gallery-entry.ready.default.kn.light.extraLarge.100';
    const { status, stdout } = run('tablet', `${page}=a slow answer`, 30_000);
    expect(status).toBe(0);
    expect(stdout).toMatch(/\n0 of \d+ addresses were .+\n0 answers did not come at once\n$/);
  }, 60_000);

  it('gives up when the app is gone, and fails', () => {
    const { status, stdout, told } = run('small', 'dead');
    expect(status).toBe(1);
    expect(stdout).toContain('0 of');
    // Three pages, and each of them twice.
    expect(told.filter((line) => line.startsWith('am start'))).toHaveLength(6);
    expect(told.at(-1)).toBe('wm density reset');
  }, 60_000);

  it('stops at once when nobody follows the log any more, and leaves the phone as it was', () => {
    const { status, stderr, told } = run('small', 'the log ends');
    expect(status).toBe(1);
    expect(stderr).toContain('adb logcat has ended by itself');
    expect(new Set(told.filter((line) => line.startsWith('am start'))).size).toBe(1);
    expect(told.at(-1)).toBe('wm density reset');
  }, 60_000);

  it('goes on to the next profile after one that failed, and still fails', () => {
    const page = 'gallery-entry.ready.default.kn.light.normal.100';
    const { status, stdout } = run('look,small', `${page}=1 0 0 0 0`);
    expect(status).toBe(1);
    expect(stdout).toMatch(/look: .+ 1 wrong\n(.|\n)+small: .+ 0 wrong/);
    expect(stdout).toContain(`- ${page}: clipped 1\n    needs 9.0x9.0 wide\n`);
  }, 60_000);

  it('takes nothing for a profile that it does not know', () => {
    expect(run('phone,watch').status).toBe(2);
  });

  it('fails when the probe does not see the planted faults', () => {
    const { status, stdout } = run('small', 'blind');
    expect(status).toBe(1);
    expect(stdout).toContain('of the planted 1 1 1 0 0');
    expect(stdout).toContain('of the planted 0 0 1 0 0');
  }, 60_000);
});
