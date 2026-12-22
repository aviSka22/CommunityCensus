import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { translate } from '@/i18n';

import { AppText } from '../base/AppText';
import { MeasureContext, type Measure } from '../base/measure';
import { useAppearance } from '../theme/appearance';
import { size } from '../tokens';

import { isClipped, isSmall, type Drawn, type TextSize } from './boxes';
import { brokenWords } from './broken-words';

interface MeasuredText {
  readonly element: Drawn;
  readonly shown: string;
  readonly lines: readonly string[];
  readonly needed: TextSize;
}

export interface Findings {
  readonly clipped: number;
  readonly small: number;
  readonly broken: number;
  /** Texts that had no Kannada, since the app started. */
  readonly missing: number;
}

/** The page counts as drawn when nothing on it changed for this long. */
const QUIET_MS = 400;

/** Holds what the texts and pressables of one page reported. */
class Reports implements Measure {
  private readonly texts = new Map<string, MeasuredText>();
  private readonly pressables = new Map<string, Drawn>();
  private changed: () => void = () => undefined;

  text: Measure['text'] = (id, element, shown, { nativeEvent: { lines } }) => {
    this.texts.set(id, {
      element: element as unknown as Drawn,
      shown,
      lines: lines.map(({ text }) => text),
      needed: {
        width: Math.max(0, ...lines.map(({ width }) => width)),
        height: lines.reduce((sum, { height }) => sum + height, 0),
      },
    });
    this.changed();
  };

  pressable: Measure['pressable'] = (id, element) => {
    this.pressables.set(id, element as unknown as Drawn);
    this.changed();
  };

  gone: Measure['gone'] = (id) => {
    if (this.texts.delete(id) || this.pressables.delete(id)) this.changed();
  };

  /** Null while the page still changes, and the counts once it stands still. */
  follow(tell: (findings: Findings | null) => void): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    this.changed = () => {
      clearTimeout(timer);
      tell(null);
      timer = setTimeout(() => tell(this.findings()), QUIET_MS);
    };
    this.changed();
    return () => {
      clearTimeout(timer);
      this.changed = () => undefined;
    };
  }

  private findings(): Findings {
    const texts = [...this.texts.values()];
    return {
      clipped: texts.filter(({ element, needed }) => isClipped(element, needed)).length,
      small: [...this.pressables.values()].filter((one) => isSmall(one, size.touchMin)).length,
      broken: texts.reduce((sum, { shown, lines }) => sum + brokenWords(shown, lines), 0),
      missing: translate.missing.size,
    };
  }
}

/**
 * Test builds only: counts what is wrong with the page inside it, and writes the counts under it
 * for the screenshot harness. The line of counts is there only once the page stands still.
 */
export function LayoutProbe({ page, children }: { page: string; children: ReactNode }) {
  const { color } = useAppearance();
  const [reports] = useState(() => new Reports());
  const [findings, setFindings] = useState<Findings | null>(null);
  // Another page or another cell is measured anew, also where no text of it changed.
  useEffect(() => reports.follow(setFindings), [reports, page]);

  return (
    <View style={styles.fill}>
      <MeasureContext value={reports}>
        <View style={styles.fill}>{children}</View>
      </MeasureContext>
      <View style={[styles.counts, { backgroundColor: color.surface }]}>
        {findings === null
          ? null
          : (
              [
                ['probe-page', page],
                ['probe-clipped', findings.clipped],
                ['probe-small', findings.small],
                ['probe-broken', findings.broken],
                ['probe-missing', findings.missing],
              ] as const
            ).map(([id, shown]) => (
              <AppText key={id} words={{ text: String(shown) }} testID={id} inBar />
            ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', minHeight: size.icon, columnGap: size.icon },
});
