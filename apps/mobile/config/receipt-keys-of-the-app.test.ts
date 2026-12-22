/** @jest-environment node */
import { createHash, generateKeyPairSync } from 'node:crypto';

import type { ConfigContext, ExpoConfig } from 'expo/config';

import published from '../../../data/reference/receipt/test-public-keys.json';

/** What the build of the real app reads from the file of its keys, which is empty until gate G1. */
const inTheFile: { key_id: string; public_key: string }[] = [];
jest.mock('./receipt-keys.production.json', () => inTheFile);

const given = { ...process.env };
afterEach(() => {
  process.env = { ...given };
  inTheFile.length = 0;
});

function configOf(variant: string): ExpoConfig {
  process.env = { ...given, APP_VARIANT: variant, BUILD_NUMBER: '42' };
  delete process.env['RECEIPT_PUBLIC_KEYS'];
  const { default: read } = jest.requireActual<{
    default: (context: ConfigContext) => ExpoConfig;
  }>('../app.config');
  return read({ config: {} } as ConfigContext);
}

/** A key that nobody has published. Its private half is gone with this test. */
function newKey() {
  const { x = '' } = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' });
  const bytes = Buffer.from(x, 'base64url');
  const key_id = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  return { key_id, public_key: bytes.toString('base64') };
}

it('the real app believes the keys of its file, and a test build does not', () => {
  const keys = [newKey(), newKey()];
  inTheFile.push(...keys);
  expect(configOf('production').extra?.['receiptKeys']).toEqual(keys);
  expect(configOf('preview').extra?.['receiptKeys']).toEqual([]);
});

it('the real app is not built with a published test key in its file', () => {
  for (const { key_id, public_key } of published) {
    inTheFile.splice(0, 1, { key_id, public_key });
    expect(() => configOf('production')).toThrow('published test key');
  }
});
