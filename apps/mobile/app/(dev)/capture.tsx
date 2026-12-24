import { useLocalSearchParams } from 'expo-router';

import { CaptureScreen, NoSuchCapture, readCapture } from '@/dev/capture/CaptureScreen';
import { useOpened } from '@/dev/to-driver';

export default function CaptureRoute() {
  useOpened();
  const capture = readCapture(useLocalSearchParams<Record<string, string>>());
  return capture === null ? <NoSuchCapture /> : <CaptureScreen capture={capture} />;
}
