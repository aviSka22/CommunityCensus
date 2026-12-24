/**
 * Which tests passed, for `tools/checks/failure-table`. Node's own JUnit report does not say when
 * a test fails after all its parts have passed.
 */
import type { TestEvent } from 'node:test/reporters';

export default async function* results(events: AsyncIterable<TestEvent>) {
  const found: { readonly name: string; readonly passed: boolean }[] = [];
  for await (const { type, data } of events) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    if (data.nesting > 0) continue;
    const isLeftOut = Boolean(data.skip) || Boolean(data.todo);
    found.push({ name: data.name, passed: type === 'test:pass' && !isLeftOut });
  }
  yield `${JSON.stringify(found, null, 2)}\n`;
}
