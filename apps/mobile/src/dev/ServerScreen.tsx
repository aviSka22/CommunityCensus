import { useEffect, useState } from 'react';

import { AppText } from '@/design-system/base/AppText';
import { Screen } from '@/design-system/components/structure/Screen';
import { server } from '@/services/auth';

import { tellDriver } from './to-driver';

/** After a question that was refused at once, for example while the server starts. */
const BETWEEN_MS = 1000;
const pause = () => new Promise((goOn) => setTimeout(goOn, BETWEEN_MS));

/** Technical lines, the same in both languages. A log of a job shows them when no answer came. */
const askedLine = (question: number) => `Question ${question}`;
const answeredLine = (seconds: number) => `Answered after ${seconds} s`;

/**
 * Test builds only: asks the census server until it says that it is ready, the way the app asks it
 * anything, and each time no longer than the app waits. A job opens this page before a flow needs
 * the server: a simulator that is new has let the first question of an app wait for more than the
 * 30 seconds, and that says nothing about the app (`e2e/parts/server-answers.yaml`).
 */
export function ServerScreen() {
  const [question, setQuestion] = useState(1);
  const [seconds, setSeconds] = useState<number>();
  useEffect(() => {
    const began = Date.now();
    let isLeft = false;
    async function ask() {
      for (let asked = 1; !isLeft; asked += 1) {
        setQuestion(asked);
        const isReady = await server.send('get', '/v1/health/ready', { as: 'nobody' }).then(
          () => true,
          () => false,
        );
        if (isLeft) return;
        if (isReady) {
          const after = Math.round((Date.now() - began) / 1000);
          setSeconds(after);
          tellDriver(`server ${asked} ${after}`);
          return;
        }
        await pause();
      }
    }
    void ask();
    return () => {
      isLeft = true;
    };
  }, []);
  return (
    <Screen testID="server">
      <AppText words={{ text: askedLine(question) }} testID="server-asked" />
      {seconds === undefined ? null : (
        <AppText words={{ text: answeredLine(seconds) }} testID="server-answered" />
      )}
    </Screen>
  );
}
