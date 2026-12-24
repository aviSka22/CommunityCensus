/** The pages of the played app, whichever phone opens them by their addresses. */
import { openPage } from '../fake-log.mjs';

import { change, enter, fault, isClosed, mark, phone, say, send, spoken } from './fake-phone.mjs';

function selfCheck() {
  const { saved, received, held, spoilt } = phone();
  const all = saved.length + received.length + held.length;
  const values = {
    all,
    saved: saved.length,
    received: received.length,
    held: held.length,
    secured: 0,
    trimmed: 0,
    verified: `${all - spoilt} of ${all}`,
    drafts: 'none',
  };
  say(`store ${all} ${all - spoilt} none`);
  for (const [id, value] of Object.entries(values)) say(`check records-${id} ${value}`);
}

export async function open(page) {
  if (fault === 'nothing shows') return;
  if (fault === 'an address goes astray' && !phone().isAstray && page.startsWith('self-check')) {
    change(() => ({ isAstray: true }));
    return;
  }
  // Whatever opens the app also asks it to send.
  await send();
  // The page that is open already is not opened again.
  const isOpen = phone().page === page;
  change(() => ({ page }));
  if (isOpen || isClosed() || !page.startsWith('self-check')) return;
  openPage(spoken, page.split('?')[1]);
  selfCheck();
  const [, button] = /do=([\w-]+)/.exec(page) ?? [];
  if (button === undefined) return;
  if (button === 'enter-households') {
    enter();
    say('check records-entered 20 of 20');
  } else if (button === 'send') say(`check sending-ending ${await send()}`);
  else say(`check records-structure ${mark(button.replace('structure-', ''))}`);
  selfCheck();
}
