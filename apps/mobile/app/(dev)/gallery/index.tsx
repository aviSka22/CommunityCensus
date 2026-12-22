import { useRouter } from 'expo-router';

import { GalleryIndex } from '@/dev/gallery/GalleryScreen';

export default function GalleryRoute() {
  const router = useRouter();
  return (
    <GalleryIndex
      onOpen={(page) => router.push({ pathname: '/gallery/[page]', params: { page } })}
      onBack={() => router.back()}
    />
  );
}
