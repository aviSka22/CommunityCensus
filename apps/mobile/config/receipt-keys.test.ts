/** @jest-environment node */
import { createHash, generateKeyPairSync } from 'node:crypto';

import published from '../../../data/reference/receipt/test-public-keys.json';
import productionKeys from './receipt-keys.production.json';
import { readReceiptKeys as read } from './receipt-keys';

/** As app.config.ts asks it. */
const readReceiptKeys = (
  variant: Parameters<typeof read>[0],
  given: string | undefined,
  production: readonly unknown[],
) => read(variant, given, production, published);

const [first, second] = published.map(({ key_id, public_key }) => ({ key_id, public_key }));
const two = JSON.stringify([first, second]);

/** A key that nobody has published. Its private half is gone with this test. */
function newKey() {
  const { x = '' } = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' });
  const bytes = Buffer.from(x, 'base64url');
  const key_id = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  return { key_id, public_key: bytes.toString('base64') };
}

describe('whose receipts a build believes', () => {
  it('is told to a test build, the current key and the spare', () => {
    for (const variant of ['development', 'preview'] as const) {
      expect(readReceiptKeys(variant, two, [])).toEqual([first, second]);
      // Such a build saves households and marks none as sent.
      expect(readReceiptKeys(variant, undefined, productionKeys)).toEqual([]);
      expect(readReceiptKeys(variant, '', productionKeys)).toEqual([]);
    }
  });

  it('is never told to the real app, which has a file of its own', () => {
    expect(() => readReceiptKeys('production', two, [])).toThrow('test builds only');
    const own = newKey();
    expect(readReceiptKeys('production', undefined, [own])).toEqual([own]);
    expect(readReceiptKeys('production', '', [])).toEqual([]);
  });

  it('stops the build of the real app at a key whose private half anyone can read', () => {
    expect(published.length).toBeGreaterThan(0);
    for (const { key_id, public_key } of published) {
      const file = [newKey(), { key_id, public_key }];
      expect(() => readReceiptKeys('production', undefined, file)).toThrow('published test key');
    }
  });

  it('is in the file of the real app no key whose private half anyone can read', () => {
    const inTheApp = readReceiptKeys('production', undefined, productionKeys);
    const names = inTheApp.map(({ key_id }) => key_id);
    expect(published.map(({ key_id }) => key_id).filter((name) => names.includes(name))).toEqual(
      [],
    );
  });

  it.each([
    ['no list', JSON.stringify(first)],
    ['no JSON', 'key'],
    ['nothing', '[null]'],
    ['a key without its ID', JSON.stringify([{ public_key: first?.public_key }])],
    // A private half that was put there by mistake is one of these.
    ['a key under the ID of another', JSON.stringify([{ ...first, key_id: second?.key_id }])],
    ['a key in hexadecimal', JSON.stringify([{ ...first, public_key: 'd7'.repeat(32) }])],
    ['a key cut short', JSON.stringify([{ ...first, public_key: 'AAAA' }])],
    [
      'a key without its padding',
      JSON.stringify([{ ...first, public_key: first?.public_key.slice(0, -1) }]),
    ],
  ])('stops the build at %s, and does not repeat what stood there', (_what, given) => {
    expect(() => readReceiptKeys('preview', given, [])).toThrow(
      /^RECEIPT_PUBLIC_KEYS (must|holds)/,
    );
    const { message } = (() => {
      try {
        readReceiptKeys('preview', given, []);
      } catch (error) {
        return error as Error;
      }
      throw new Error('It was taken.');
    })();
    expect(message).not.toContain(first?.public_key.slice(0, 8));
  });
});
