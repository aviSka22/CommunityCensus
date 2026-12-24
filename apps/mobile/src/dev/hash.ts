/**
 * A short hash for the pages of the test builds: the same for the same text, and another one as
 * soon as a letter of it differs. A driver learns by it that something is as it was, without being
 * told what it is. It is quick and not a secure one; what is kept is checked by SHA-256.
 */
export function shortHash(text: string): string {
  // Two runs of FNV-1a, each with a number of its own, over the two halves of every letter's code.
  const run = (start: number, factor: number): string => {
    let hash = start;
    for (let at = 0; at < text.length; at += 1) {
      const code = text.charCodeAt(at);
      hash = Math.imul(hash ^ (code & 0xff), factor);
      hash = Math.imul(hash ^ (code >>> 8), factor);
    }
    return ((hash ^ (hash >>> 15)) >>> 0).toString(16).padStart(8, '0');
  };
  return `${run(0x811c9dc5, 0x01000193)}${run(0x9e3779b9, 0x01000193)}`;
}
