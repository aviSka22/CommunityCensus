/** The server of the job, as the flows of the sending ask it: `tools/phone/job-server`. */
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

const JOB_SERVER =
  process.env['JOB_SERVER'] ?? path.join(import.meta.dirname, '../../../../tools/phone/job-server');

/** What the server holds (tools/fault-injection/compare, `whole`). */
export interface Held {
  readonly stored: number;
  /** Of these, the ones that a leader is to look at. */
  readonly held: number;
  /** Whatever stands there twice, or not as it was signed for. */
  readonly problems: readonly string[];
  /** The number of the last entry in its ledger. */
  readonly last: number;
}

export type Server = ReturnType<typeof askServer>;

export function askServer(folder: string) {
  const members = readFileSync(path.join(folder, 'members'), 'utf8').trim().split('\n');
  const asked = spawn(JOB_SERVER, ['ask', folder], { stdio: ['pipe', 'pipe', 'inherit'] });
  const answers = createInterface({ input: asked.stdout })[Symbol.asyncIterator]();
  async function holds(): Promise<Held> {
    asked.stdin.write('{"ask": "whole"}\n');
    const { value } = (await answers.next()) as { value: string | undefined };
    if (value === undefined) throw new Error('the job server does not answer');
    return JSON.parse(value) as Held;
  }
  const tell = (command: string, value: number) =>
    execFileSync(JOB_SERVER, [command, folder, `${value}`], { stdio: 'inherit' });
  return {
    /** How many there are to sign in. */
    members: members.length,
    /** The number of the first member, the second and so on. */
    mobile(member: number): string {
      const mobile = members[member - 1];
      if (mobile === undefined) throw new Error(`the server has no member ${member}`);
      return mobile;
    },
    /** The newest code that was sent to this member. */
    code: (member: number) =>
      execFileSync(JOB_SERVER, ['code', folder, `${member}`], { encoding: 'utf8' }).trim(),

    holds,
    /** From the next check-in on each phone hears that all that is stored now is in a copy (S17). */
    async secure(): Promise<void> {
      tell('secured', (await holds()).last);
    },
    /** So many days ahead is the clock that a phone hears at each check-in. 0 is the right time. */
    setAhead: (days: number): void => void tell('ahead', days),
    stop: () => void asked.stdin.end(),
  };
}
