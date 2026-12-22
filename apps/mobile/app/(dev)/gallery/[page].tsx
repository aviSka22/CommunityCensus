import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { ProbedGalleryPage } from '@/dev/gallery/GalleryScreen';
import { isGalleryPage } from '@/dev/gallery/pages';

export default function GalleryPageRoute() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const router = useRouter();
  if (!isGalleryPage(page)) return <Redirect href="/gallery" />;
  return <ProbedGalleryPage page={page} onBack={() => router.back()} />;
}
