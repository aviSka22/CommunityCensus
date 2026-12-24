/** @jest-environment node */
import { answerWith } from './checkin-testing';
import { createReferenceRun, type ReferenceParts } from './reference-run';

/** A phone that holds the form up to marker 7 and version 3 of its list, and what it asks for. */
function setUp({ canKeep = true, inTestGroup = false, hasList = true } = {}) {
  const asked: string[] = [];
  let marker = 7;
  const fetch =
    (what: string, then = () => undefined) =>
    () => {
      asked.push(what);
      then();
      return Promise.resolve();
    };
  const parts: ReferenceParts = {
    forms: () => ({
      ...{ canKeep, inTestGroup: () => inTestGroup, marker: () => marker },
      beginAgain: () => void (marker = 0),
    }),
    formInUse: () => 2,
    places: () => Promise.resolve(hasList ? { listId: 'synthetic-1', version: 3 } : null),
    fetchForms: fetch('the form'),
    fetchPlaces: fetch('the places'),
  };
  const run = createReferenceRun(parts);
  const signal = new AbortController().signal;
  /** What it asks for after this answer. */
  const after = async (forms_marker: number, version: number, more: object = {}) => {
    const places = { list_id: 'synthetic-1', version };
    const reference = { forms_marker, places };
    await run.fetchNew(answerWith({ form_test_group: false, reference, ...more }), signal);
    return asked.splice(0);
  };
  return { parts, run, asked, signal, after };
}

it('asks for nothing where nothing is new', async () => {
  const { after } = setUp();
  for (let time = 0; time < 20; time += 1) expect(await after(7, 3)).toEqual([]);
});

it('asks for what is new, and for nothing else', async () => {
  const { after } = setUp();
  expect(await after(8, 3)).toEqual(['the form']);
  expect(await after(7, 4)).toEqual(['the places']);
  expect(await after(8, 4)).toEqual(['the form', 'the places']);
});

describe('the form', () => {
  it('is asked for by a member who enters or leaves the test group', async () => {
    expect(await setUp().after(7, 3, { form_test_group: true })).toEqual(['the form']);
    const tester = setUp({ inTestGroup: true });
    expect(await tester.after(7, 3, { form_test_group: false })).toEqual(['the form']);
    expect(await tester.after(7, 3, { form_test_group: true })).toEqual([]);
  });

  it('is asked for where the server counts from below the phone, as after a restore', async () => {
    expect(await setUp().after(5, 3)).toEqual(['the form']);
  });

  it('is asked for from the beginning once the server has raised its epoch', async () => {
    const { run, after } = setUp();
    run.beginAgain();
    // It has counted on to the same number since, and means other changes by it.
    expect(await after(7, 3)).toEqual(['the form']);
  });

  it('is not asked for where the file could not keep it', async () => {
    expect(await setUp({ canKeep: false }).after(8, 3)).toEqual([]);
  });
});

describe('the list of places', () => {
  it('is asked for neither where the version is lower, nor where the list is another one', async () => {
    const { after } = setUp();
    expect(await after(7, 2)).toEqual([]);
    const places = { list_id: 'karnataka-1', version: 9 };
    expect(await after(7, 3, { reference: { forms_marker: 7, places } })).toEqual([]);
  });

  it('is not asked for where the phone has none, and says so', async () => {
    const { run, after } = setUp({ hasList: false });
    expect(await after(7, 9)).toEqual([]);
    expect(await run.placesVersion()).toBeNull();
    expect(await setUp().run.placesVersion()).toBe(3);
  });

  it('that cannot be opened keeps nothing back', async () => {
    const { parts, signal, asked } = setUp();
    const run = createReferenceRun({ ...parts, places: () => Promise.reject(new Error('gone')) });
    expect(await run.placesVersion()).toBeNull();
    const reference = { forms_marker: 8, places: { list_id: 'synthetic-1', version: 9 } };
    await run.fetchNew(answerWith({ form_test_group: false, reference }), signal);
    expect(asked).toEqual(['the form']);
  });
});

it('asks for nothing on the word of the upload credential, which is told of neither', async () => {
  const { run, asked, signal } = setUp();
  await run.fetchNew(answerWith(), signal);
  expect(asked).toEqual([]);
});

it('asks for no list once the run is over', async () => {
  const { parts } = setUp();
  const stop = new AbortController();
  const asked: string[] = [];
  const run = createReferenceRun({
    ...parts,
    fetchForms: () => Promise.resolve(stop.abort()),
    fetchPlaces: () => Promise.resolve(asked.push('the places')),
  });
  const reference = { forms_marker: 8, places: { list_id: 'synthetic-1', version: 9 } };
  await run.fetchNew(answerWith({ reference }), stop.signal);
  expect(asked).toEqual([]);
});
