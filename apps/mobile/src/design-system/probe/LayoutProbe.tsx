import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { translate } from '@/i18n';

import { AppText } from '../base/AppText';
import { MeasureContext, type Measure } from '../base/measure';
import { useAppearance } from '../theme/appearance';
import { layout, size } from '../tokens';

import { clippedBy, isAstray, isSmall, textSize, type Drawn, type TextSize } from './boxes';
import { brokenWords } from './broken-words';

interface MeasuredText {
  readonly element: Drawn;
  readonly shown: string;
  readonly lines: readonly string[];
  readonly needed: TextSize;
}

export interface Findings {
  /** How each text that is cut stands against what cuts it. */
  readonly cuts: readonly string[];
  /** How long each text with a broken word is, and each line that the phone made of it. */
  readonly breaks: readonly string[];
  readonly clipped: number;
  readonly small: number;
  readonly broken: number;
  /** Texts that had no Kannada, since the app started. */
  readonly missing: number;
  /** Columns wider than they may be, or not in the middle of a wide screen. */
  readonly astray: number;
}

/** The order in which the counts are written; `e2e/screens/run.ts` reads them so. */
const COUNTS = ['clipped', 'small', 'broken', 'missing', 'astray'] as const;

/** The page counts as drawn when nothing on it changed for this long. */
const QUIET_MS = 400;

/** Holds what the texts and pressables of one page reported. */
class Reports implements Measure {
  private readonly texts = new Map<string, MeasuredText>();
  private readonly pressables = new Map<string, Drawn>();
  private readonly columns = new Map<string, Drawn>();
  private changed: () => void = () => undefined;

  text: Measure['text'] = (id, element, shown, fontSize, { nativeEvent: { lines } }) => {
    this.texts.set(id, {
      element: element as unknown as Drawn,
      shown,
      lines: lines.map(({ text }) => text),
      needed: textSize(lines, fontSize),
    });
    this.changed();
  };

  pressable: Measure['pressable'] = (id, element) => {
    this.pressables.set(id, element as unknown as Drawn);
    this.changed();
  };

  column: Measure['column'] = (id, element) => {
    this.columns.set(id, element as unknown as Drawn);
    this.changed();
  };

  gone: Measure['gone'] = (id) => {
    const known = [this.texts, this.pressables, this.columns];
    if (known.some((reported) => reported.delete(id))) this.changed();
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
    const cuts = texts
      .map(({ element, needed }) => clippedBy(element, needed))
      .filter((cut) => cut !== null);
    const words = texts.map(({ shown, lines }) => ({
      broken: brokenWords(shown, lines),
      lengths: `${shown.length} ${lines.map((line) => line.length).join(',')}`,
    }));
    return {
      cuts,
      breaks: words.filter(({ broken }) => broken > 0).map(({ lengths }) => lengths),
      clipped: cuts.length,
      small: [...this.pressables.values()].filter((one) => isSmall(one, size.touchMin)).length,
      broken: words.reduce((sum, { broken }) => sum + broken, 0),
      missing: translate.missing.size,
      astray: [...this.columns.values()].filter((one) => isAstray(one, layout.columnMax)).length,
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
  useEffect(
    () =>
      reports.follow((found) => {
        setFindings(found);
        if (found === null) return;
        // The harness waits for the last of these lines in the phone's log. They hold no text of
        // the page.
        const counted = ['probe', page, ...COUNTS.map((count) => found[count])].join(' ');
        const lines = [
          ...found.cuts.map((cut) => `cut ${page} ${cut}`),
          ...found.breaks.map((lengths) => `broken ${page} ${lengths}`),
          counted,
        ];
        // eslint-disable-next-line no-console
        for (const line of lines) console.info(line);
      }),
    [reports, page],
  );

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
                ['page', page],
                ...COUNTS.map((count) => [count, String(findings[count])] as const),
              ] as const
            ).map(([id, shown]) => (
              <AppText key={id} words={{ text: shown }} testID={`probe-${id}`} inBar />
            ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', minHeight: size.icon, columnGap: size.icon },
});
