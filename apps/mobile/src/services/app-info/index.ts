import * as Application from 'expo-application';
import Constants from 'expo-constants';

import { readApiBaseUrl, readVariant, type Variant } from '../../../config/identity';
import type { ReceiptKey } from '../../../config/receipt-keys';

export interface AppInfo {
  readonly variant: Variant;
  readonly version: string;
  readonly buildNumber: string;
  /** The census server that this build talks to. */
  readonly apiBaseUrl: string;
  /** Where this build says that a newer app is found. The server's own word on it goes first. */
  readonly storeUrl: string;
}

const readExtra = () => (Constants.expoConfig?.extra ?? {}) as Readonly<Record<string, unknown>>;

/** What this build is. The variant comes from the build itself, never from the server. */
export function readAppInfo(): AppInfo {
  const { variant: saidVariant, apiBaseUrl, storeUrl } = readExtra();
  // A build that does not say what it is shows no test screens.
  const variant = typeof saidVariant === 'string' ? readVariant(saidVariant) : 'production';
  return {
    variant,
    // Checked again here, so that nothing in the build can bring clear text with it.
    apiBaseUrl: readApiBaseUrl(variant, typeof apiBaseUrl === 'string' ? apiBaseUrl : undefined),
    storeUrl: typeof storeUrl === 'string' ? storeUrl : '',
    version: Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '',
    buildNumber: Application.nativeBuildVersion ?? '',
  };
}

/** Where a test build has its own checks. Production has no such page, and does not name one. */
export function readTestPage(): string | null {
  const { testPage } = readExtra();
  return typeof testPage === 'string' ? testPage : null;
}

/** Whose receipts this build believes. They were checked when it was made (config/receipt-keys.ts). */
export function readReceiptKeys(): readonly ReceiptKey[] {
  const { receiptKeys } = readExtra();
  return Array.isArray(receiptKeys) ? (receiptKeys as ReceiptKey[]) : [];
}
