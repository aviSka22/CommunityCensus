#!/usr/bin/env node
/**
 * Stands in for `tools/phone/job-server`: a server that keeps the IDs that are sent to it, and
 * answers what it holds. FAKE_FAULT says what is wrong with it.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';

const [command, folder, number] = process.argv.slice(2);
const port = Number(process.env.JOB_SERVER_PORT ?? 0);
const fault = process.env.FAKE_FAULT ?? '';
const stored = path.join(folder, 'stored');
const running = path.join(folder, 'pid');
/** The number of the last entry that is in a copy, and by how many days the clock is ahead. */
const told = (what) => {
  const file = path.join(folder, what);
  return existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0;
};
const DAY = 24 * 60 * 60 * 1000;
/** Of its ledger. The first household has the next one. */
const BEFORE_ALL = 12;
const MEMBERS = ['0900000011', '0900000022', '0900000033'];

/**
 * What comes on a session is a list of IDs. On a credential they are named, and held. `due` is a
 * check-in, with the households of which the phone would let go.
 */
function serve() {
  const all = new Set();
  const held = new Set();
  /** In one move: whoever asks what is held is a process of its own. */
  const keep = () => {
    writeFileSync(`${stored}.new`, JSON.stringify({ all: [...all], held: [...held] }));
    renameSync(`${stored}.new`, stored);
  };
  keep();
  createServer((phone) => {
    phone.on('error', () => undefined);
    createInterface({ input: phone }).on('line', (line) => {
      const asked = JSON.parse(line);
      if (asked.due !== undefined) return phone.write(`${JSON.stringify(checkIn(asked, all))}\n`);
      const ids = Array.isArray(asked) ? asked : (asked.ids ?? []);
      for (const id of fault === 'forgets one' ? ids.slice(1) : ids) {
        all.add(id);
        if (!Array.isArray(asked)) held.add(id);
      }
      if (ids.length > 0) keep();
      phone.write(`${JSON.stringify(asked.ids ?? asked)}\n`);
    });
  }).listen(port, '127.0.0.1');
}

const checkIn = ({ due }, all) => ({
  inCopy: [...all].slice(0, Math.max(0, told('secured') - BEFORE_ALL)),
  time: Date.now() + told('ahead') * DAY,
  holds: due.filter((id) => all.has(id)),
});

const answers = () =>
  new Promise((tell) => {
    const probe = connect(port, '127.0.0.1');
    probe.on('connect', () => tell(true)).on('error', () => tell(false));
    probe.on('connect', () => probe.destroy());
  });

function holds() {
  const { all, held } = JSON.parse(readFileSync(stored, 'utf8'));
  const isTwice = fault === 'stored twice' && all.length > 0;
  return {
    stored: all.length,
    held: fault === 'held for a leader' ? Math.min(1, all.length) : held.length,
    problems: isTwice ? [`${all[0]} stands 2 times in households`] : [],
    last: BEFORE_ALL + all.length,
  };
}

if (command === 'serve') serve();
else if (command === 'authority') {
  mkdirSync(folder);
  writeFileSync(path.join(folder, 'authority'), number);
} else if (command === 'start') {
  writeFileSync(path.join(folder, 'members'), `${MEMBERS.join('\n')}\n`);
  const { pid } = spawn(process.execPath, [import.meta.filename, 'serve', folder], {
    detached: true,
    stdio: 'ignore',
  });
  writeFileSync(running, `${pid}`);
  while (!(await answers())) await pause(10);
  process.exit();
} else if (command === 'stop' && existsSync(running)) {
  process.kill(Number(readFileSync(running, 'utf8')));
  rmSync(running);
} else if (command === 'secured' || command === 'ahead') {
  writeFileSync(path.join(folder, command), number);
} else if (command === 'code') process.stdout.write(`${MEMBERS[number - 1].slice(-6)}\n`);
else if (command === 'ask') {
  for await (const line of createInterface({ input: process.stdin })) {
    process.stdout.write(`${JSON.stringify(line.includes('whole') ? holds() : {})}\n`);
  }
}
