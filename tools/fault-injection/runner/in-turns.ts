/**
 * So many pieces of work, a few at once, each with its number. They come back in their order.
 * After one that fails no other begins, and it is told once those under way have ended.
 */
export async function inTurns<T>(
  count: number,
  atOnce: number,
  work: (number: number) => Promise<T>,
): Promise<T[]> {
  const done: T[] = [];
  let next = 0;
  const worker = async () => {
    while (next < count) {
      const number = next;
      next += 1;
      try {
        done[number] = await work(number);
      } catch (error) {
        next = count;
        throw error;
      }
    }
  };
  for (const ended of await Promise.allSettled(Array.from({ length: atOnce }, worker))) {
    if (ended.status === 'rejected') throw ended.reason;
  }
  return done;
}
