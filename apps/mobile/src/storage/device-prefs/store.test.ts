/** @jest-environment node */
import { DEFAULTS } from './keys';
import { openPreferences, type PreferenceFiles } from './store';

class Files implements PreferenceFiles {
  current: string | null;
  next: string | null;
  constructor(current: string | null = null, next: string | null = null) {
    this.current = current;
    this.next = next;
  }
  readCurrent = () => this.current;
  readNext = () => this.next;
  replace = (content: string) => {
    this.current = content;
    this.next = null;
  };
}

describe('device preferences', () => {
  it('begins in Kannada, light, at the normal size', () => {
    expect(openPreferences(new Files()).all()).toEqual({
      language: 'kn',
      languageChosen: 'no',
      languageUnsent: 'no',
      theme: 'light',
      textSize: 'normal',
      locationAsked: 'no',
    });
  });

  it('keeps a choice across a restart', () => {
    const files = new Files();
    const store = openPreferences(files);
    store.set('language', 'en');
    store.set('theme', 'phone');
    store.set('textSize', 'extraLarge');
    expect(openPreferences(files).all()).toMatchObject({
      language: 'en',
      theme: 'phone',
      textSize: 'extraLarge',
    });
  });

  it.each(['', '{"language":"e', '[]', 'null', '"en"', '{"language":"xx","theme":3}'])(
    'ignores a file that holds %j',
    (content) => {
      expect(openPreferences(new Files(content)).all()).toEqual(DEFAULTS);
    },
  );

  it('keeps what makes sense in a file of another version', () => {
    const files = new Files('{"language":"en","theme":"sepia","later":true}');
    expect(openPreferences(files).all()).toEqual({ ...DEFAULTS, language: 'en' });
  });

  it('takes the whole next file when the app stopped before it was in place', () => {
    const whole = '{"language":"en","theme":"dark","textSize":"large"}';
    expect(openPreferences(new Files(null, whole)).all().theme).toBe('dark');
    // While the current file is whole, a half-written next one is nothing.
    expect(openPreferences(new Files(whole, '{"langu')).all().theme).toBe('dark');
  });

  it('keeps the choice in memory when the phone cannot write, says so, and writes it when asked', () => {
    const files = new Files();
    const { replace } = files;
    files.replace = () => {
      throw new Error('no space');
    };
    const store = openPreferences(files);
    const heard = jest.fn();
    store.subscribe(heard);
    expect(store.isKept()).toBe(true);
    store.set('theme', 'dark');
    expect(store.all().theme).toBe('dark');
    expect(store.isKept()).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
    store.keep();
    expect(store.isKept()).toBe(false);
    expect(openPreferences(files).all().theme).toBe('light');
    files.replace = replace;
    store.keep();
    expect(store.isKept()).toBe(true);
    // The first refusal and this success are news. The second refusal is none.
    expect(heard).toHaveBeenCalledTimes(2);
    expect(openPreferences(files).all().theme).toBe('dark');
  });

  it('writes a choice that was not kept along with the next one', () => {
    const files = new Files();
    const { replace } = files;
    files.replace = () => {
      throw new Error('no space');
    };
    const store = openPreferences(files);
    store.set('theme', 'dark');
    files.replace = replace;
    store.set('textSize', 'large');
    expect(store.isKept()).toBe(true);
    expect(openPreferences(files).all()).toMatchObject({ theme: 'dark', textSize: 'large' });
  });

  it('changes several at once in one write, and tells of them once', () => {
    const files = new Files();
    const written: string[] = [];
    const { replace } = files;
    files.replace = (content) => {
      written.push(content);
      replace(content);
    };
    const store = openPreferences(files);
    const heard = jest.fn();
    store.subscribe(heard);
    store.change({ language: 'en', languageChosen: 'yes', languageUnsent: 'yes' });
    expect(written).toHaveLength(1);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(openPreferences(files).all()).toMatchObject({ language: 'en', languageUnsent: 'yes' });
    store.change({ language: 'en', languageChosen: 'yes' });
    expect(written).toHaveLength(1);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('tells its listeners once for a change, and not for the same value', () => {
    const store = openPreferences(new Files());
    const heard = jest.fn();
    const stop = store.subscribe(heard);
    store.set('language', 'en');
    store.set('language', 'en');
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    store.set('language', 'kn');
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
