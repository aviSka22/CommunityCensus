---
paths:
  - "apps/mobile/app/**/*"
  - "apps/mobile/src/design-system/**/*"
  - "apps/mobile/src/screens/**/*"
  - "apps/mobile/src/i18n/**/*"
  - "tools/i18n/**/*"
  - "docs/architecture/design-system.md"
  - "docs/architecture/screen-map.md"
---

# Design system, language and accessibility

The values, components and form behaviour are in `docs/architecture/design-system.md`. Source: master plan Parts 5 and 6.

## Design system

- No screen may use a colour, size or gap that is not in the named values file. A lint rule enforces it.
- Colours are named by job. Status is never shown by colour alone: one fixed icon and a word every time.
- Two weights only. No italics, synthetic bold, letter-spacing or all-capitals.
- Motion is at most 150 milliseconds and only shows that something was saved, sent or missed. Off when the phone asks for reduced motion.
- A new component is added to the gallery in the same change.

## The screen checklist

Every screen, before its stage is TESTED:

- Defines the five states: loading, empty, offline, error, success.
- Works in both languages with no hard-coded text, in both themes.
- Shows nothing clipped and no word broken across lines, at three text sizes and 200 percent system scale, with each state that applies captured, proven in the screenshot matrix.
- Has had its Kannada pictures opened by the session and the five points recorded (`docs/architecture/design-system.md` section 10).
- Names every control for screen readers, in reading order.
- Has every touch target at least 48 by 48.
- Behaves offline as its row in the screen map says.
- Has its row in `docs/architecture/screen-map.md` up to date.

## Record states

- Draft shows as Draft; Saved as On this phone ("Sending now" while a request is in flight); Received, Secured and Trimmed as Sent; held by the server as Sent, "with your leader"; a flag the collector must act on as Needs attention, with the reason and what to do (PA-34).
- Three answer words are fixed and never mixed: Not asked, Not answered, Not said.

## Language

- Two files, `en.json` and `kn.json`, with identical keys. CI fails on a missing key, a mismatched placeholder or text written inside a screen. A missing Kannada text falls back to English, never to a raw key.
- During the build the session writes everyday Kannada from the glossary and marks it awaiting review; a native reader corrects it before the gate. The mark is kept in `tools/i18n`, and unreviewed Kannada is never presented as final. `export-review` names a screenshot for each key, so the reader sees it in place.
- Use the terms in the glossary. Do not mix "household" and "family" for the same thing.
- Text wraps to a second line. It is never cut with dots, because a cut Kannada word can change meaning.
- Never transform text while it is being typed: that breaks Kannada keyboards. Normalise at Save.
- Dates, times and numbers use the app's own formatters: day, month, year; 12-hour time; Indian time; lakh and crore grouping; Latin digits in both languages. Kannada digits typed into a number field are converted.
- The consent notice always shows Kannada first.
- Server messages that reach a member carry a code and parameters, and are worded on the phone in the member's language. The server's fallback sentence, in both languages, is shown only for a code the phone does not know.
- Kannada written outside the two app files (form labels, push titles, the invitation page, the SMS text, the fallback sentences) is listed in `tools/i18n/sources.yaml` and reviewed and counted like the app's own text (PA-26).

## Accessibility

- The bar is WCAG 2.1 level AA on the whole collection flow.
- Contrast: text 4.5 to 1 or better; large text and icons 3 to 1 or better, checked by script.
- The app works one-handed and in portrait, and does not depend on sound or colour.
- Nothing times out while a form is open.

## Conventions added during implementation

None yet.
