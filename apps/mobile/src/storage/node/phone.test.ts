/** @jest-environment node */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** The module as a test file gets it when it begins, and what it does when that file is done. */
function newTestFile() {
  const atTheEnd: (() => void)[] = [];
  const hook = jest.spyOn(globalThis, 'afterAll').mockImplementation((done) => {
    atTheEnd.push(done as () => void);
  });
  let phones = undefined as unknown as typeof import('./phone');
  jest.isolateModules(() => {
    phones = jest.requireActual<typeof import('./phone')>('./phone');
  });
  hook.mockRestore();
  return { ...phones, end: () => atTheEnd.forEach((done) => done()) };
}

describe('the folder of a phone in the tests', () => {
  it('goes when the tests of a file are done, with those of its twins', async () => {
    const { PhoneFolder, end } = newTestFile();
    const phone = new PhoneFolder();
    await phone.start();
    const folders = [phone.folder, phone.twin().folder];
    phone.reinstall();
    folders.push(phone.folder);
    expect(folders.map(existsSync)).toEqual([true, true, true]);
    end();
    expect(folders.map(existsSync)).toEqual([false, false, false]);
  });

  it('is another one after the app was ended, with all that was on the storage', async () => {
    const { PhoneFolder, Killed, end } = newTestFile();
    const phone = new PhoneFolder();
    await phone.start();
    const [dead, before] = [phone.folder, phone.look()];
    expect(() => phone.kill()).toThrow(Killed);
    expect([dead, phone.folder].map(existsSync)).toEqual([false, true]);
    expect(phone.look()).toEqual(before);
    end();
  });

  it('is out of reach for the app that was ended, also once the next one has started', async () => {
    const { PhoneFolder, Killed, mustBeOpen, end } = newTestFile();
    const phone = new PhoneFolder();
    const { members } = await phone.start();
    const { database } = mustBeOpen(await members.open('0912345678'));
    const [{ files }, keys] = [phone.parts(), phone.keyStore()];
    expect(() => phone.kill()).toThrow(Killed);
    await phone.start();

    const before = phone.look();
    const heard: string[] = [];
    phone.fault = (step) => void heard.push(step);
    const write = () =>
      database.write((all) => all.run("INSERT INTO phone_status VALUES ('a', 'b')"));
    await expect(write()).rejects.toThrow(Killed);
    expect(await members.open('0987654321')).toBe('no_answer');
    await expect(keys.set('dbkey.a', 'b')).rejects.toThrow(Killed);
    expect(() => files.create('mark')).toThrow(Killed);
    // Only its files are closed, as the system does it.
    await database.close();
    expect(phone.look()).toEqual(before);
    expect(heard).toEqual([]);
    end();
  });

  it('stays where the process was given it, as a process that a test kills was', () => {
    const folder = mkdtempSync(join(tmpdir(), 'phone-'));
    const { PhoneFolder, Killed, end } = newTestFile();
    const phone = new PhoneFolder(folder);
    phone.parts().files.create('given');
    expect(() => phone.kill()).toThrow(Killed);
    end();
    expect(existsSync(phone.folder)).toBe(false);
    expect(readFileSync(join(folder, 'given'), 'utf8')).toBe('');
    rmSync(folder, { recursive: true });
  });
});
