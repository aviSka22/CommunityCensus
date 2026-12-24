import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { translate } from '@/i18n';

import { AppText } from '../base/AppText';
import { MeasureContext, type Measure } from '../base/measure';
import { useAppearance } from '../theme/appearance';
import { layout, size } from '../tokens';

import {
  clippedBy,
  isAstray,
  isSmall,
  pointsBelow,
  textSize,
  type Drawn,
  type TextSize,
} from './boxes';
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
  /** Points of the page that stand below what is in sight. That is no fault. */
  readonly below: number;
}

/** The order in which the counts are written; `e2e/screens/run.ts` reads them so. */
const COUNTS = ['clipped', 'small', 'broken', 'missing', 'astray'] as const;

/** The page counts as drawn when nothing on it changed for this long. */
const QUIET_MS = 400;

/** A page that has not come to rest for this long is told of, so that it can be seen why. */
const RESTLESS_MS = 5000;

/** What can change on a page, in the order in which the counts of a restless one are written. */
const CHANGES = ['text', 'pressable', 'column', 'gone'] as const;

/** Holds what the texts and pressables of one page reported. */
class Reports implements Measure {
  private readonly texts = new Map<string, MeasuredText>();
  private readonly pressables = new Map<string, Drawn>();
  private readonly columns = new Map<string, Drawn>();
  private changed: (what: (typeof CHANGES)[number]) => void = () => undefined;

  text: Measure['text'] = (id, element, shown, fontSize, { nativeEvent: { lines } }) => {
    this.texts.set(id, {
      element: element as unknown as Drawn,
      shown,
      lines: lines.map(({ text }) => text),
      needed: textSize(lines, fontSize),
    });
    this.changed('text');
  };

  pressable: Measure['pressable'] = (id, element) => {
    this.pressables.set(id, element as unknown as Drawn);
    this.changed('pressable');
  };

  column: Measure['column'] = (id, element) => {
    this.columns.set(id, element as unknown as Drawn);
    this.changed('column');
  };

  gone: Measure['gone'] = (id) => {
    const known = [this.texts, this.pressables, this.columns];
    if (known.some((reported) => reported.delete(id))) this.changed('gone');
  };

  /**
   * Null while the page still changes, and the counts once it stands still. While it does not, it
   * says from time to time how often each kind of thing changed.
   */
  follow(
    tell: (findings: Findings | null) => void,
    tellRestless: (changes: readonly number[]) => void,
  ): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let restlessFrom = Date.now();
    const times = { text: 0, pressable: 0, column: 0, gone: 0 };
    const wait = () => {
      clearTimeout(timer);
      tell(null);
      timer = setTimeout(() => {
        timer = undefined;
        tell(this.findings());
      }, QUIET_MS);
    };
    this.changed = (what) => {
      if (timer === undefined) restlessFrom = Date.now();
      times[what] += 1;
      wait();
      if (Date.now() - restlessFrom < RESTLESS_MS) return;
      restlessFrom = Date.now();
      tellRestless(CHANGES.map((change) => times[change]));
    };
    wait();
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
      below: pointsBelow(texts.map(({ element }) => element)),
    };
  }
}

interface ProbeProps {
  readonly page: string;
  /** Takes each line for the harness. They hold no text of the page. */
  readonly tell: (line: string) => void;
  readonly children: ReactNode;
}

/**
 * Test builds only: counts what is wrong with the page inside it, and writes the counts under it
 * for the screenshot harness. They can be found once the page stands still. Before that they hold
 * their place, unseen, or they would take it from a page that is measured already.
 */
export function LayoutProbe({ page, tell, children }: ProbeProps) {
  const { color } = useAppearance();
  const [reports] = useState(() => new Reports());
  const [findings, setFindings] = useState<Findings | null>(null);
  // Another page or another cell is measured anew, also where no text of it changed.
  // The harness waits for the line of counts. It shows the others when a page is wrong or did not
  // come.
  useEffect(() => {
    const write = (mark: string, words: string) => tell(`${mark} ${page} ${words}`);
    return reports.follow(
      (found) => {
        setFindings(found);
        if (found === null) return;
        for (const cut of found.cuts) write('cut', cut);
        for (const lengths of found.breaks) write('broken', lengths);
        if (found.below > 0) write('below', `${found.below}`);
        write('probe', COUNTS.map((count) => found[count]).join(' '));
      },
      (changes) => write('restless', changes.join(' ')),
    );
  }, [reports, page, tell]);

  const counts = [
    ['page', page],
    ...COUNTS.map((count) => [count, String(findings?.[count] ?? 0)] as const),
  ] as const;
  return (
    <View style={styles.fill}>
      <MeasureContext value={reports}>
        <View style={styles.fill}>{children}</View>
      </MeasureContext>
      <View
        style={[
          styles.counts,
          { backgroundColor: color.surface },
          findings === null && styles.unseen,
        ]}
      >
        {counts.map(([id, shown]) => (
          <AppText
            key={id}
            words={{ text: shown }}
            testID={findings === null ? undefined : `probe-${id}`}
            inBar
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', minHeight: size.icon, columnGap: size.icon },
  unseen: { opacity: 0 },
});
