import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

/** Well within the ten seconds after which the driver of the pictures looks what became of a page. */
const SILENT_MS = 5000;

/**
 * The number of the address that a driver opened, and all that was said since. Null where nobody
 * waits for an answer.
 */
let asked: { readonly n: string; readonly said: string[] } | null = null;
let silence: ReturnType<typeof setTimeout> | undefined;

// eslint-disable-next-line no-console
const write = (line: string) => console.info(line);

/**
 * One line for the phone's log, where the drivers in `e2e/` read what a page of the test builds has
 * to say: numbers, codes and names of pages, and never a text of a page.
 *
 * Android drops a line of its log when it is too busy, and on the newest one the last word of a page
 * did not reach its driver about once in 1500 times. So a page that has fallen silent says
 * everything a second time.
 */
export function tellDriver(line: string): void {
  write(line);
  if (asked === null) return;
  asked.said.push(line);
  clearTimeout(silence);
  silence = setTimeout(sayAgain, SILENT_MS);
}

function sayAgain(): void {
  asked?.said.forEach((line) => write(`again ${line}`));
}

/**
 * The first word of a page is the number of the address that opened it, `&n=17`. What a page says
 * counts for its driver from there on (`e2e/adb.ts`). A page that comes back under the same number
 * goes on with what was said.
 */
export function useOpened(): void {
  const { n } = useLocalSearchParams<{ n?: string }>();
  useEffect(() => {
    if (n === asked?.n) return;
    clearTimeout(silence);
    asked = n === undefined ? null : { n, said: [] };
    if (n !== undefined) tellDriver(`opened ${n}`);
  }, [n]);
}

/** For the address of a page that leaves itself and comes back: its driver still waits. */
export const numberAsked = () => ({ n: asked?.n });
