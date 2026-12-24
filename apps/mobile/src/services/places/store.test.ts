/** @jest-environment node */
import {
  copyFileSync,
  readdirSync,
  readFileSync,
  statSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { openStoreOn } from '@/services/record-store/testing';
import { failing, Killed, PhoneFolder } from '@/storage/node/phone';
import type { Storage } from '@/storage/ports';

import { openCopyToSearch } from './file';
import { createPlaces } from './store';
import { appList, carriedList, FakePlaces, listIn, startPlaces, updateFrom } from './testing';

const COPY = 'places.db';
const FIRST = carriedList();
const versioned = (version: number, ...more: readonly string[]) =>
  carriedList(`UPDATE place_meta SET version = ${version}`, ...more);
/** The same list later: a village in it has another name. */
const SECOND = versioned(2, `UPDATE place SET name_en = 'Second' WHERE name_en = 'Bellipura'`);
const OTHER_LIST = carriedList(`UPDATE place_meta SET list_id = 'karnataka-1'`);

const mysuru = new FakePlaces(FIRST).named('Mysuru');
const heldOn = (phone: PhoneFolder) => listIn(phone.path(COPY));
/** The names in the folder. SQLite leaves a log beside a file that is open. */
const filesOn = (phone: PhoneFolder) =>
  readdirSync(phone.folder)
    .filter((name) => !/-(wal|shm)$/.test(name))
    .sort();
const logOn = (phone: PhoneFolder) => statSync(phone.path(`${COPY}-wal`)).size;
/** An update came on it, and the app was ended before the log of that went into the file. */
async function phoneWithLog(): Promise<PhoneFolder> {
  const phone = new PhoneFolder();
  await startPlaces(phone, FIRST).about();
  const update = new DatabaseSync(phone.path(COPY));
  update.exec('UPDATE place_meta SET version = 2');
  const later = phone.twin();
  update.close();
  return later;
}
/** What an app writes, from its start until it can answer. */
async function stepsOf(phone: PhoneFolder, carried: string) {
  const steps: string[] = [];
  phone.fault = (step) => void steps.push(step);
  const about = await startPlaces(phone, carried).about();
  phone.fault = () => undefined;
  return { about, steps };
}

describe('the copy that is searched', () => {
  it('is the list of the app, brought out once', async () => {
    const phone = new PhoneFolder();
    const first = await stepsOf(phone, FIRST);
    expect(first.about).toEqual({
      ...{ listId: 'synthetic-1', version: 1 },
      count: listIn(FIRST).places.length,
    });
    expect(first.steps.filter((step) => step.startsWith('bring'))).toHaveLength(1);
    expect(heldOn(phone)).toEqual(listIn(FIRST));
    expect(filesOn(phone)).toEqual([expect.stringMatching(/^places\.compared-/), COPY]);

    const later = await stepsOf(phone, FIRST);
    expect(later.about).toEqual(first.about);
    expect(later.steps.filter((step) => !/^places\.db: (PRAGMA|SELECT)/.test(step))).toEqual([
      'open places.db',
    ]);
  });

  it('is opened by the first who asks, and once for all who ask together', async () => {
    const phone = new PhoneFolder();
    const places = startPlaces(phone, FIRST);
    expect(filesOn(phone)).toEqual([]);
    const opened: string[] = [];
    phone.fault = (step) => void (step === `open ${COPY}` && opened.push(step));
    const answers = await Promise.all([places.get(mysuru.id), places.about(), places.about()]);
    expect(answers[0]?.names.en).toBe('Mysuru');
    expect(opened).toHaveLength(1);
  });

  it('is rid of the log that an update left beside it, and of nothing that stands in it', async () => {
    const phone = await phoneWithLog();
    expect(logOn(phone)).toBeGreaterThan(0);
    expect(await startPlaces(phone, FIRST).about()).toMatchObject({ version: 2 });
    expect(logOn(phone)).toBe(0);
  });

  it('cannot be changed by who searches', async () => {
    const phone = new PhoneFolder();
    const parts = { ...phone.parts(), carried: phone.carrying(FIRST) };
    const connection = await openCopyToSearch(parts);
    await expect(connection.run('UPDATE place_meta SET version = 9')).rejects.toThrow('storage');
    await connection.close();
    expect(heldOn(phone).version).toBe(1);
  });
});

describe('an app that is installed over another one', () => {
  it('brings its list where that is later, and where it is another list', async () => {
    for (const next of [SECOND, OTHER_LIST]) {
      const phone = new PhoneFolder();
      await startPlaces(phone, FIRST).about();
      const { about, steps } = await stepsOf(phone, next);
      expect({ ...listIn(next), count: about.count }).toMatchObject(about);
      expect(steps.filter((step) => step.startsWith('bring'))).toHaveLength(1);
      expect(heldOn(phone)).toEqual(listIn(next));
      // The mark of the app before is gone with its list.
      expect(filesOn(phone)).toHaveLength(2);
    }
  });

  it.each([
    ['an earlier one', FIRST],
    ['the same one again', versioned(2, `UPDATE place SET name_en = 'Not this' WHERE row_id = 1`)],
  ])('leaves what was fetched since, where its list is %s', async (_which, carried) => {
    const phone = new PhoneFolder();
    const places = startPlaces(phone, FIRST);
    const server = new FakePlaces(FIRST);
    server.load([{ id: server.named('Bellipura').id, name_en: 'Fetched' }]);
    await updateFrom(server, places);
    const before = heldOn(phone);
    expect(before.places.map((place) => place.name_en)).toContain('Fetched');

    await startPlaces(phone, carried).about();
    expect(heldOn(phone)).toEqual(before);
    // It is not brought out again to be compared.
    const { steps } = await stepsOf(phone, carried);
    expect(steps.filter((step) => step.startsWith('bring'))).toEqual([]);
  });

  it('brings its list where it cannot read the tables of the other app', async () => {
    const phone = new PhoneFolder();
    copyFileSync(versioned(7, 'PRAGMA user_version = 2', 'DROP TABLE place'), phone.path(COPY));
    expect(await startPlaces(phone, FIRST).about()).toMatchObject({ version: 1 });
  });
});

describe('a copy that is damaged', () => {
  const spoil: Record<string, (path: string) => void> = {
    'is no database': (path) => writeFileSync(path, 'No list of places.'.repeat(1000)),
    'is empty': (path) => truncateSync(path),
    'is cut short': (path) => truncateSync(path, 8192),
    'has no version': (path) => copyFileSync(carriedList('DELETE FROM place_meta'), path),
  };
  it.each(Object.keys(spoil))('is replaced where it %s', async (how) => {
    const phone = new PhoneFolder();
    await startPlaces(phone, FIRST).about();
    const later = phone.twin();
    spoil[how]?.(later.path(COPY));
    const places = startPlaces(later, FIRST);
    expect((await places.get(mysuru.id))?.names.en).toBe('Mysuru');
    expect(heldOn(later)).toEqual(listIn(FIRST));
  });

  it('is replaced when that shows only in the middle of a question', async () => {
    const phone = new PhoneFolder();
    const places = startPlaces(phone, FIRST);
    await places.about();
    let brought = 0;
    phone.fault = (step) => {
      if (step === 'bring places.new.db') brought += 1;
      else if (brought === 0) failing(/place_word/, 11)(step);
    };
    const search = () => places.search('mys', { level: 'taluk', language: 'en' });
    // Two who type at once both get their answer from the one new copy.
    const found = await Promise.all([search(), search()]);
    expect(found.map(({ places: rows }) => rows.map(({ names }) => names.en))).toEqual([
      ['Mysuru'],
      ['Mysuru'],
    ]);
    expect(brought).toBe(1);
    expect(heldOn(phone)).toEqual(listIn(FIRST));
  });

  it('is replaced once, also for whoever is in the middle of a longer question', async () => {
    const phone = new PhoneFolder();
    const { storage, ...parts } = phone.parts();
    /** As on a phone, a refusal takes its time too. */
    const slow: Storage = {
      async open(name) {
        const connection = await storage.open(name);
        const all: typeof connection.all = (statement, ...values) =>
          connection.all<never>(statement, ...values).catch(async (error: unknown) => {
            await new Promise(setImmediate);
            throw error;
          });
        return { ...connection, all };
      },
    };
    const places = createPlaces({ ...parts, storage: slow, carried: phone.carrying(FIRST) });
    await places.about();
    const opened: string[] = [];
    phone.fault = (step) => {
      if (/^(bring|open) /.test(step)) opened.push(step);
      else if (opened.length === 0) failing(/WHERE p\.id/, 11)(step);
    };
    // The first one finds it damaged. The other finds it closed, between two statements, when the
    // new copy is already under way.
    const [one, found] = await Promise.all([
      places.get(mysuru.id),
      places.search('mys', { level: 'taluk', within: mysuru.id, language: 'en' }),
    ]);
    expect(one?.names.en).toBe('Mysuru');
    expect(found.places.map(({ names }) => names.en)).toEqual(['Mysuru']);
    expect(opened).toEqual(['bring places.new.db', 'open places.new.db', `open ${COPY}`]);
  });

  it('is not asked without an end, where the list of the app has the same fault', async () => {
    const phone = new PhoneFolder();
    const places = startPlaces(phone, FIRST);
    let brought = 0;
    phone.fault = (step) => {
      if (step.startsWith('bring')) brought += 1;
      failing(/FROM place_word/, 11)(step);
    };
    await expect(places.search('', { level: 'taluk', language: 'en' })).rejects.toThrow(
      'unreadable',
    );
    expect(brought).toBe(2);
  });

  it('is not replaced by a list that came damaged out of the app', async () => {
    const phone = new PhoneFolder();
    await startPlaces(phone, FIRST).about();
    // What is read first is right in it. Only a look at every page finds the wrong one.
    const damaged = versioned(2);
    const bytes = readFileSync(damaged);
    writeFileSync(damaged, bytes.fill(0xff, bytes.length - 4096));
    expect(await startPlaces(phone, damaged).about()).toMatchObject({ version: 1 });
    expect(heldOn(phone)).toEqual(listIn(FIRST));
    expect(filesOn(phone)).toHaveLength(2);
    // Nothing remembers that this list was here, so a right one comes.
    expect(await startPlaces(phone, SECOND).about()).toMatchObject({ version: 2 });
  });

  it('takes nothing of a member with it', async () => {
    const phone = new PhoneFolder();
    const { member } = await openStoreOn(phone);
    await member.database.close();
    await startPlaces(phone, FIRST).about();
    const others = ({ look }: PhoneFolder) =>
      Object.entries(look.call(phone)).filter(([name]) => !name.startsWith('places.'));
    const before = others(phone);
    expect(before.length).toBeGreaterThan(1);
    writeFileSync(phone.path(COPY), 'x');
    await startPlaces(phone, SECOND).about();
    expect(others(phone)).toEqual(before);
  });
});

describe('a copy that is of no use goes before the list of the app comes, which needs its room', () => {
  /** Tells what of the copy still stood there when the app's own list was brought. */
  function watch(phone: PhoneFolder, fault: (step: string) => void = () => undefined) {
    const seen: { copy?: string[] } = {};
    phone.fault = (step) => {
      if (step.startsWith('bring')) {
        seen.copy = readdirSync(phone.folder).filter((name) => name.startsWith(COPY));
      } else if (seen.copy === undefined) fault(step);
    };
    return seen;
  }

  it('where it is damaged', async () => {
    const phone = new PhoneFolder();
    const places = startPlaces(phone, FIRST);
    await places.about();
    const inUse = watch(phone, failing(/WHERE p\.id/, 11));
    expect(await places.get(mysuru.id)).not.toBeNull();
    expect(inUse.copy).toEqual([]);

    const later = phone.twin();
    writeFileSync(later.path(COPY), 'No list of places.'.repeat(1000));
    const atTheStart = watch(later);
    expect(await startPlaces(later, FIRST).get(mysuru.id)).not.toBeNull();
    expect(atTheStart.copy).toEqual([]);
  });

  it('where the phone has no room for its log to go into the file', async () => {
    const phone = await phoneWithLog();
    const seen = watch(phone, failing(/wal_checkpoint/, 13));
    expect(await startPlaces(phone, FIRST).about()).toMatchObject({ version: 1 });
    expect(seen.copy).toEqual([]);
    expect(heldOn(phone)).toEqual(listIn(FIRST));
  });
});

describe('the file of a copy goes only when nobody has it open', () => {
  // Its room would not come back, and whoever closes it later takes the log of the next one away.
  const goes = `remove ${COPY}`;
  /** Every file that goes, and how many have it open. The copy is damaged until it is gone. */
  function watch(phone: PhoneFolder) {
    const open = new Map<string, number>();
    const gone: [step: string, open: number][] = [];
    const count = (name: string, more: number) => open.set(name, (open.get(name) ?? 0) + more);
    phone.fault = (step) => {
      const [act = '', name = ''] = step.split(' ');
      if (act === 'open') count(name, 1);
      if (step === `${act} close`) count(act.slice(0, -1), -1);
      if (act === 'remove' || act === 'rename') gone.push([step, open.get(name) ?? 0]);
      if (!gone.some(([one]) => one === goes)) failing(/WHERE p\.id/, 11)(step);
    };
    return gone;
  }

  it.each([
    ['the app comes with a later one', FIRST, SECOND],
    ['it cannot be read', versioned(7, 'PRAGMA user_version = 2'), FIRST],
    ['it proves damaged in use', FIRST, FIRST],
  ])('where %s', async (_when, before, carried) => {
    const phone = new PhoneFolder();
    copyFileSync(before, phone.path(COPY));
    const gone = watch(phone);
    expect(await startPlaces(phone, carried).get(mysuru.id)).not.toBeNull();
    expect(gone).toContainEqual([goes, 0]);
    expect(gone.filter(([, open]) => open > 0)).toEqual([]);
  });

  it('where a page of an update is being written into it', async () => {
    const phone = new PhoneFolder();
    const gone = watch(phone);
    const places = startPlaces(phone, FIRST);
    const server = new FakePlaces(FIRST);
    server.load([{ id: mysuru.id, name_en: 'Fetched' }]);
    const update = await places.beginUpdate();
    const page = server.page(update.listId, update.version, null);
    if (!('areas' in page)) throw new Error('No page.');
    const [, found] = await Promise.all([update.apply(page), places.get(mysuru.id)]);
    expect(found?.names.en).toBe('Mysuru');
    expect(gone).toContainEqual([goes, 0]);
    expect(gone.filter(([, open]) => open > 0)).toEqual([]);
  });
});

describe('a trouble that passes', () => {
  it('leaves the copy as it is, and the next question is answered', async () => {
    const phone = new PhoneFolder();
    const server = new FakePlaces(FIRST);
    server.load([{ id: server.named('Bellipura').id, name_en: 'Fetched' }]);
    await updateFrom(server, startPlaces(phone, FIRST));
    const before = heldOn(phone);
    for (const step of [/^open places\.db/, /FROM place_meta/, /WHERE p\.id/]) {
      const places = startPlaces(phone, FIRST);
      phone.fault = failing(step);
      await expect(places.get(mysuru.id)).rejects.toThrow('storage failed');
      phone.fault = () => undefined;
      expect(await places.get(mysuru.id)).not.toBeNull();
      expect(heldOn(phone)).toEqual(before);
    }
  });

  it('on a full phone, the list that is there goes on until there is room for the later one', async () => {
    const phone = new PhoneFolder();
    await startPlaces(phone, FIRST).about();
    phone.fault = failing(/^bring/, 13);
    expect(await startPlaces(phone, SECOND).about()).toMatchObject({ version: 1 });
    phone.fault = () => undefined;
    expect(await startPlaces(phone, SECOND).about()).toMatchObject({ version: 2 });
  });

  it.each([
    ['for the first time', null],
    ['in the place of an earlier one', FIRST],
  ])('a list that came only in part, %s, takes no room on the phone', async (_when, before) => {
    const phone = new PhoneFolder();
    if (before !== null) await startPlaces(phone, before).about();
    const whole = filesOn(phone);
    phone.fault = (step) => {
      endInTheMiddle(phone, SECOND)(step);
      failing(/^bring/, 13)(step);
    };
    const opened = startPlaces(phone, SECOND).about();
    await (before === null ? expect(opened).rejects.toThrow('full') : opened);
    expect(filesOn(phone)).toEqual(whole);
  });

  it('where there is no list yet, nobody is told that there are no places', async () => {
    const phone = new PhoneFolder();
    const places = startPlaces(phone, FIRST);
    phone.fault = failing(/^bring/, 13);
    await expect(places.search('', { level: 'district', language: 'en' })).rejects.toThrow('full');
    phone.fault = () => undefined;
    expect((await places.search('', { level: 'district', language: 'en' })).places).toHaveLength(3);
  });
});

/** Half of the file is there when the app is ended in the middle of the copying. */
const endInTheMiddle = (phone: PhoneFolder, carried: string) => (step: string) => {
  if (!step.startsWith('bring ')) return;
  const bytes = readFileSync(carried);
  writeFileSync(phone.path(step.slice(6)), bytes.subarray(0, bytes.length / 2));
};

describe('wherever the app is ended while the list comes', () => {
  it.each([
    ['for the first time', null, SECOND],
    ['in the place of an earlier one', FIRST, SECOND],
    ['in the place of another list', OTHER_LIST, SECOND],
    ['to be compared with a later one', SECOND, FIRST],
  ])('%s, the next start has a whole one', async (_when, before, carried) => {
    const start = new PhoneFolder();
    if (before !== null) await startPlaces(start, before).about();
    const settled = start.twin();
    await startPlaces(settled, carried).about();
    const { listId, version, places } = heldOn(settled);

    let kills = 0;
    for (let at = 1; ; at += 1) {
      const phone = start.twin();
      let steps = 0;
      phone.fault = (step) => {
        steps += 1;
        if (steps < at) return;
        endInTheMiddle(phone, carried)(step);
        phone.kill();
      };
      const isOver = await startPlaces(phone, carried)
        .about()
        .then(
          () => true,
          (error: unknown) => {
            if (!(error instanceof Killed)) throw error;
            return false;
          },
        );
      phone.fault = () => undefined;
      await startPlaces(phone, carried).about();
      expect(heldOn(phone)).toMatchObject({ listId, version, places });
      expect(filesOn(phone)).toEqual(filesOn(settled));
      if (isOver) break;
      kills += 1;
    }
    expect(kills).toBeGreaterThan(10);
  });
});

it('holds every place of the list that this checkout carries', async () => {
  const phone = new PhoneFolder();
  const { version, count } = await startPlaces(phone, appList()).about();
  expect(version).toBe(1);
  expect(count).toBeGreaterThan(30_000);
});
