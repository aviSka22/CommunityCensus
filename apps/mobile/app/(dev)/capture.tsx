import { useLocalSearchParams } from 'expo-router';

import { CaptureScreen, NoSuchCapture, readCapture } from '@/dev/capture/CaptureScreen';

export default function CaptureRoute() {
  const capture = readCapture(useLocalSearchParams<Record<string, string>>());
  return capture === null ? <NoSuchCapture /> : <CaptureScreen capture={capture} />;
}
