import { Stack } from 'expo-router';

import { GalleryFailed } from '@/dev/gallery/GalleryScreen';

/** Test builds only: `metro.config.js` leaves this whole folder out of a production build. */
export default function DevLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'none' }}>
      {/* The harness opens hundreds of addresses in a row; one screen shows them all. */}
      <Stack.Screen name="capture" dangerouslySingular />
    </Stack>
  );
}

export function ErrorBoundary({ retry }: { retry: () => Promise<void> }) {
  return <GalleryFailed onRetry={() => void retry()} />;
}
