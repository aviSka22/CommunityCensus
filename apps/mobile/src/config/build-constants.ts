/**
 * Whether a marker counts that stands in for a copy off the server's site, where there is no such
 * copy: in development and test. No phone of a member may take one, because it would let go of
 * households that stand in no copy at all. The builds for tests carry `build-constants.test-build.ts`
 * in place of this file (metro.config.js), and `tools/phone/production-bundle` looks into a build
 * for members.
 */
export const ACCEPT_STANDIN_MARKER = false;
