/** So many pieces of work, a few at once, each with its number. They come back in their order. */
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
      done[number] = await work(number);
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
  return done;
}
