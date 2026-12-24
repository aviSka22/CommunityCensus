import { PLACE } from '@/services/collection';

import { PlaceRows } from './place/PlaceRows';
import { reasonFor } from './place/words';
import { StepPage, type StepProps } from './StepPage';

/** The empty row can lie below the edge of the phone, and with it the reason. */
const AT_ONCE = {};

/** The place of the last household stands here already, so most families need only Next. */
export function PlaceView(props: StepProps) {
  const { form, flow } = props;
  const { place, isPlaceGone, look, problems } = form;
  const isMissing = problems.some(({ question }) => question === PLACE);
  return (
    <StepPage {...props} title="place.title" loadingRows={4}>
      <PlaceRows
        chosen={place}
        onChoose={flow.choosePlace}
        reason={reasonFor(isPlaceGone, isMissing)}
        look={look?.at === PLACE ? look : isPlaceGone ? AT_ONCE : null}
        lists={flow.placeLists}
      />
    </StepPage>
  );
}
