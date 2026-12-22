import { Stack, useRouter } from 'expo-router';

import { GalleryFailed } from '@/dev/gallery/GalleryScreen';

/** Test builds only: `metro.config.js` leaves this whole folder out of a production build. */
export default function DevLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'none' }} />;
}

export function ErrorBoundary({ retry }: { retry: () => Promise<void> }) {
  useRouter();
  return <GalleryFailed onRetry={() => void retry()} />;
}
