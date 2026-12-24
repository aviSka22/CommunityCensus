/**
 * Lets Node itself run the headless parts of the app: `node --import <this file> <a .ts file>`.
 * Node leaves out the types; this finds the files as the app's own imports name them, and as a build
 * for tests takes them (metro.config.js).
 */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const SOURCE = new URL('../../', import.meta.url);
const ENDINGS = ['', '.test-build.ts', '.ts', '/index.ts'];

registerHooks({
  resolve(name, context, next) {
    if (!/^(@\/|\.\.?\/)/.test(name)) return next(name, context);
    const wanted = name.startsWith('@/')
      ? new URL(name.slice(2), SOURCE)
      : new URL(name, context.parentURL);
    const ending = ENDINGS.find(
      (one) => /\.\w+$/.test(wanted.href + one) && existsSync(fileURLToPath(wanted.href + one)),
    );
    const found = next(ending === undefined ? name : wanted.href + ending, context);
    // The app's bundler takes a JSON file as it is. Node has to be told what it is.
    return found.url.endsWith('.json') ? { ...found, importAttributes: { type: 'json' } } : found;
  },
});
