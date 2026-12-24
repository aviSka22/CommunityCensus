/**
 * Whether a marker counts that stands in for a copy off the server's site, where there is no such
 * copy: in development and test. No phone of a member may take one, because it would let go of
 * households that stand in no copy at all. A build for development and tests carries
 * `build-constants.test-build.ts` in the place of this file, and `tools/phone/production-bundle`
 * looks into a build for members.
 */
export const ACCEPT_STANDIN_MARKER = false;
