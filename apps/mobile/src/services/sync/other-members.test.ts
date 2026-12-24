/** @jest-environment node */
import { createOtherMembers, type OtherFile } from './other-members';

const file = (memberId: string, fileNo: number, more: Partial<OtherFile> = {}): OtherFile => ({
  ...{ memberId, fileNo, isKept: false, waiting: 1 },
  ...more,
});
const kept = (memberId: string, fileNo: number) => file(memberId, fileNo, { isKept: true });

/** The files of a phone, and which of them a run would look into. */
function phone(files: readonly OtherFile[]) {
  let list = files;
  const others = createOtherMembers({ list: () => list });
  const toSend = (memberId: string | null) =>
    others.toSend(memberId).map(({ memberId: whose, fileNo }) => `${whose} ${fileNo}`);
  return { others, toSend, become: (next: readonly OtherFile[]) => void (list = next) };
}

describe('the files that a run looks into', () => {
  it('come member after member: who is signed in first, and of the others the file in use', () => {
    const { toSend } = phone([
      ...[kept('chitra', 2), kept('chitra', 1), file('chitra', 3)],
      ...[kept('anna', 2), kept('anna', 1)],
      ...[file('bina', 2), kept('bina', 1)],
    ]);
    const others = ['bina 2', 'bina 1', 'chitra 3', 'chitra 1', 'chitra 2'];
    expect(toSend('anna')).toEqual(['anna 1', 'anna 2', ...others]);
    expect(toSend(null)).toEqual(['anna 1', 'anna 2', ...others]);
    expect(toSend('chitra').slice(0, 3)).toEqual(['chitra 3', 'chitra 1', 'chitra 2']);
  });

  it('are all of them once after a start of the app, whatever their counts say', () => {
    const none = file('bina', 1, { waiting: 0 });
    const { others, toSend } = phone([none, file('chitra', 1)]);
    expect(toSend('anna')).toEqual(['bina 1', 'chitra 1']);
    others.looked(none);
    expect(toSend('anna')).toEqual(['chitra 1']);
    // Looked into or not, one in which households wait is looked into again.
    others.looked(file('chitra', 1));
    expect(toSend('anna')).toEqual(['chitra 1']);
  });

  it('hold one again that was found empty, as soon as households wait in it', () => {
    const none = file('bina', 1, { waiting: 0 });
    const { others, toSend, become } = phone([none]);
    others.looked(none);
    expect(toSend('anna')).toEqual([]);
    become([file('bina', 1, { waiting: 2 })]);
    expect(toSend('anna')).toEqual(['bina 1']);
  });

  it('tell the files of one member apart', () => {
    const files = [file('bina', 2, { waiting: 0 }), { ...kept('bina', 1), waiting: 0 }];
    const { others, toSend } = phone(files);
    others.looked(files[0]!);
    expect(toSend('anna')).toEqual(['bina 1']);
  });
});
