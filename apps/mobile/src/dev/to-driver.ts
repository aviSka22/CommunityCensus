import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

/** Well within the ten seconds after which the driver of the pictures looks what became of a page. */
const SILENT_MS = 5000;

/** All of it since a driver opened the page. Null where nobody waits for an answer. */
let said: string[] | null = null;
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
  if (said === null) return;
  said.push(line);
  clearTimeout(silence);
  silence = setTimeout(sayAgain, SILENT_MS);
}

function sayAgain(): void {
  said?.forEach((line) => write(`again ${line}`));
}

/**
 * The first word of a page is the number of the address that opened it, `&n=17`. What a page says
 * counts for its driver from there on (`e2e/adb.ts`).
 */
export function useOpened(): void {
  const { n } = useLocalSearchParams<{ n?: string }>();
  useEffect(() => {
    clearTimeout(silence);
    said = n === undefined ? null : [];
    if (n !== undefined) tellDriver(`opened ${n}`);
  }, [n]);
}
