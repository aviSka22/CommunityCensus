import { ProbeScreen } from '@/dev/step-up/ProbeScreen';
import { useOpened } from '@/dev/to-driver';

export default function StepUpProbeRoute() {
  useOpened();
  return <ProbeScreen />;
}
