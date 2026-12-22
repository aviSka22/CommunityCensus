#!/usr/bin/env node
/**
 * Stands in for `tools/phone/job-server`: a server that keeps the IDs that are sent to it, and
 * answers what it holds. FAKE_FAULT says what is wrong with it.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';

const [command, folder, number] = process.argv.slice(2);
const port = Number(process.env.JOB_SERVER_PORT ?? 0);
const fault = process.env.FAKE_FAULT ?? '';
const stored = path.join(folder, 'stored');
const running = path.join(folder, 'pid');
const MEMBERS = ['0900000011', '0900000022', '0900000033'];

function serve() {
  const held = new Set();
  const keep = () => writeFileSync(stored, [...held].join('\n'));
  keep();
  createServer((phone) => {
    phone.on('error', () => undefined);
    createInterface({ input: phone }).on('line', (line) => {
      const asked = JSON.parse(line);
      if (Array.isArray(asked)) {
        const taken = fault === 'forgets one' ? asked.slice(1) : asked;
        taken.forEach((id) => held.add(id));
        keep();
      }
      phone.write(`${line}\n`);
    });
  }).listen(port, '127.0.0.1');
}

const answers = () =>
  new Promise((tell) => {
    const probe = connect(port, '127.0.0.1');
    probe.on('connect', () => tell(true)).on('error', () => tell(false));
    probe.on('connect', () => probe.destroy());
  });

function holds() {
  const ids = readFileSync(stored, 'utf8').split('\n').filter(Boolean);
  const isTwice = fault === 'stored twice' && ids.length > 0;
  return {
    stored: ids.length,
    held: fault === 'held for a leader' ? Math.min(1, ids.length) : 0,
    problems: isTwice ? [`${ids[0]} stands 2 times in households`] : [],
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
} else if (command === 'code') process.stdout.write(`${MEMBERS[number - 1].slice(-6)}\n`);
else if (command === 'ask') {
  for await (const line of createInterface({ input: process.stdin })) {
    process.stdout.write(`${JSON.stringify(line.includes('whole') ? holds() : {})}\n`);
  }
}
