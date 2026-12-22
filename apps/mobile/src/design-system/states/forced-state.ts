import { createContext } from 'react';

/** What a screen can be made to show. `ready` is the screen with its content. */
export const SHOWN_STATES = ['ready', 'loading', 'empty', 'error', 'offline', 'too_old'] as const;
export type ShownState = (typeof SHOWN_STATES)[number];

/**
 * Lets a test build open any screen in any of its states (PA-52). In a release it is always null:
 * only the capture route, which a production build does not hold, gives it a value.
 */
export const ForcedStateContext = createContext<ShownState | null>(null);
