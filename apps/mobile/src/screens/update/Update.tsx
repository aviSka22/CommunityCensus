import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { MainButton, SecondaryButton } from '@/design-system/components/actions/buttons';
import { Banner } from '@/design-system/components/feedback/Banner';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { ScreenStates } from '@/design-system/states/ScreenStates';
import { useFormat, type Words } from '@/i18n';
import { useOffline } from '@/services/network-state';
import { updates, useUpdates, type UpdateStatus } from '@/services/update-status';

/** `newer`: the records on this phone are of a newer app than this one, so nothing can be opened. */
export type UpdateMode = Exclude<UpdateStatus, { kind: 'none' }> | { readonly kind: 'newer' };

/** From the notice on Home. */
export function UpdateScreen() {
  const router = useRouter();
  const { status } = useUpdates();
  // Also when the minimum is taken back while the member reads.
  if (status.kind === 'none') return <Redirect href="/" />;
  const goBack = () => router.back();
  return (
    <Update
      mode={status}
      onBack={goBack}
      onContinue={() => {
        void updates.goOn();
        goBack();
      }}
    />
  );
}

/** At the start, in place of all screens, once for each thing that there is to say. */
export function UpdateGateScreen({ onContinue }: { readonly onContinue: () => void }) {
  const { status } = useUpdates();
  const isOver = status.kind === 'none';
  useEffect(() => {
    if (isOver) onContinue();
  }, [isOver, onContinue]);
  if (isOver) return null;
  return (
    <Update
      mode={status}
      onContinue={() => {
        void updates.goOn();
        onContinue();
      }}
    />
  );
}

/** In place of all screens, and with no way past it: this app cannot read what is here. */
export const NewerRecordsScreen = () => <Update mode={{ kind: 'newer' }} />;

type Ways = Pick<UpdateViewProps, 'mode' | 'onBack' | 'onContinue'>;

function Update(ways: Ways) {
  const { link } = useUpdates();
  const [isClosed, setClosed] = useState(false);
  return (
    <UpdateView
      {...ways}
      offline={useOffline()}
      link={isClosed ? link : null}
      onUpdate={() => {
        setClosed(false);
        Linking.openURL(link).catch(() => setClosed(true));
      }}
    />
  );
}

export interface UpdateViewProps {
  readonly mode: UpdateMode;
  readonly offline: boolean;
  /** What the member can open by hand, where the store did not open. */
  readonly link: string | null;
  readonly onUpdate: () => void;
  readonly onContinue?: () => void;
  readonly onBack?: () => void;
}

/** Update available or required. The button opens the store, for nothing else changes the app (PA-46). */
export function UpdateView(props: UpdateViewProps) {
  const { mode, offline, link, onUpdate, onContinue, onBack } = props;
  const { words, detail, version } = useSaid(mode);
  return (
    <ScreenStates
      state="ready"
      offline={offline}
      offlineWords="state.needs_network"
      top={<TopBar title="state.update" onBack={onBack} />}
      action={
        <>
          <MainButton
            words={offline ? 'update.needs_network' : 'update.now'}
            onPress={onUpdate}
            disabled={offline}
            testID="update-now"
          />
          {onContinue === undefined ? null : (
            <SecondaryButton words="common.continue" onPress={onContinue} testID="go-on-without" />
          )}
        </>
      }
      testID="update"
    >
      <AppText words={words} role="heading" header testID={`update-${mode.kind}`} />
      {version === null ? null : (
        <AppText words={{ key: 'update.version', values: { version } }} tone="textSecondary" />
      )}
      <AppText words={detail} />
      {link === null ? null : (
        <>
          <Banner kind="error" words="update.no_store" detail="update.link" testID="no-store" />
          <AppText words={{ text: brokenAtSigns(link) }} testID="store-link" />
        </>
      )}
    </ScreenStates>
  );
}

interface Said {
  readonly words: Words;
  readonly detail: Words;
  readonly version: string | null;
}

function useSaid(mode: UpdateMode): Said {
  const format = useFormat();
  if (mode.kind === 'newer') {
    return { words: 'gate.newerData.what', detail: 'gate.newerData.what_to_do', version: null };
  }
  if (mode.kind === 'available') {
    return { words: 'update.available', detail: 'state.kept_safe', version: mode.version };
  }
  if (mode.isStopped) {
    return { words: 'state.too_old', detail: 'state.too_old_safe', version: null };
  }
  const date = format.calendarDate(mode.stopsOn);
  const words = { key: 'update.by_date', values: { date } } as const;
  return { words, detail: 'update.after_date', version: null };
}

/** A long address with places at which a line may end, so that none of its words is cut in two. */
const brokenAtSigns = (link: string): string => link.replace(/[/?=&.]+/g, '$&\u200B');
