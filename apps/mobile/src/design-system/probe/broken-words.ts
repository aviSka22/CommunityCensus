/** After one of these a line may end, although no space follows. */
const MAY_END_A_LINE = /[\s\-–—/\u200B]$/;

/**
 * How many words a phone broke across lines, from the lines that it drew. Lines that do not add
 * up to the text count as one more, so that a phone that reports them otherwise is noticed.
 */
export function brokenWords(shown: string, lines: readonly string[]): number {
  // A word is known by where it begins, so that one broken twice counts once.
  const broken = new Set<number>();
  let from = 0;
  for (const line of lines.map((drawn) => drawn.trim()).filter((drawn) => drawn !== '')) {
    const at = shown.indexOf(line, from);
    if (at < 0 || shown.slice(from, at).trim() !== '') return broken.size + 1;
    const before = shown.slice(0, at);
    if (at === from && from > 0 && !MAY_END_A_LINE.test(before)) {
      broken.add(before.search(/\S+$/));
    }
    from = at + line.length;
  }
  return shown.slice(from).trim() === '' ? broken.size : broken.size + 1;
}
