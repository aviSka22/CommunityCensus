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
const otherStates = real.flatMap((page) => page.states.filter((state) => state !== 'ready'));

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
      const ready = shots.filter((shot) => shot.page === page && shot.state === 'ready');
      expect(ready.filter(({ phoneScale }) => phoneScale === 1)).toHaveLength(12);
      expect(ready.filter(({ phoneScale }) => phoneScale === 2)).toHaveLength(4);
    }
    const others = shots.filter(({ state }) => state !== 'ready').map(nameOf);
    expect(others).toEqual(
      real.flatMap(({ screen, fixture, states }) =>
        states
          .filter((state) => state !== 'ready')
          .map((state) => `${screen}.${state}.${fixture}.kn.light.extraLarge.100`),
      ),
    );
    for (const state of ['loading', 'empty', 'error', 'offline', 'too_old']) {
      expect(others).toContain(`sample.${state}.default.kn.light.extraLarge.100`);
    }
  });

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

  it('give what the session looks at: Kannada, Light, at Normal and at 200 percent', () => {
    const names = PROFILES.look.shots(PAGES).map(nameOf);
    expect(names).toHaveLength(real.length * 2);
    expect(names).toContain('sample.ready.default.kn.light.normal.100');
    expect(names).toContain('sample.ready.default.kn.light.extraLarge.200');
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

  function run(profile: string, fault = '') {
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
          SCREENS_FIRST_MS: '1500',
          SCREENS_NEXT_MS: '1500',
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
    expect(readdirSync(path.join(folder, 'look')).sort()).toEqual(names.sort());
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

  it('fails when a page does not show, and prints what the page itself says', () => {
    const page = 'gallery-entry.ready.default.kn.light.normal.100';
    const { status, stdout, stderr } = run('look', page);
    expect(status).toBe(1);
    expect(stdout).toContain(`${real.length * 2 - 1} of ${real.length * 2} pages shown, 1 wrong`);
    expect(stdout).toContain(`${page}: did not show`);
    expect(stderr).toContain(`\nopened ${page}\nrestless ${page} 300 0 0 0\n`);
  }, 60_000);

  it('gives up when the app is gone, and fails', () => {
    const { status, stdout, told } = run('small', 'dead');
    expect(status).toBe(1);
    expect(stdout).toContain('0 of');
    expect(told.filter((line) => line.startsWith('am start'))).toHaveLength(3);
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
