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
- Names every control for screen readers, in reading order. What is to be read aloud by itself is an `AppText` with `live`, never a live region of its own: React Native has those on Android only, and `AppText` announces the text on an iPhone.
- Has every touch target at least 48 by 48.
- Behaves offline as its row in the screen map says.
- Has its row in `docs/architecture/screen-map.md` up to date.

## Record states

- Draft shows as Draft; Saved as On this phone ("Sending now" while a request is in flight); Received, Secured and Trimmed as Sent; held by the server as Sent, "with your leader"; a flag the collector must act on as Needs attention, with the reason and what to do (PA-34). `memberWord` in `src/services/entries/` is the only place where the word is chosen, and `StateWord` in `src/screens/entries/` draws it (S18).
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

## Conventions added during implementation (S04)

**Components** are in `apps/mobile/src/design-system/`: `components/` by group (structure, actions, choices, entry, feedback, records, people, map), the screen states in `states/`, the pieces under them in `base/`, the values in `tokens.ts`.

- A screen is a `ScreenStates`: it asks for the empty and error words and the offline flag, so that no state is forgotten. The slots are `top`, `action` and `tabs`; the content stands in one centred column. The strip that says there is no network is the first thing of what scrolls. Nothing stands outside its own parent, as a negative margin would let it: on a phone the probe counts its text as cut.
- Text is `AppText` with `words`: a key, `{ key, values, count }`, or `{ text }` for what is the member's own or already formatted. What can be pressed is made with `AppPressable`, which asks for a spoken `name`. `useSpoken` joins several words into one name.
- `useAppearance().stacks` is true above the largest in-app size: put side-by-side pieces under each other then. Do not leave that to `flexWrap`: on a phone a row never wraps for its only child that both grows and shrinks, although in a browser it does.
- `eslint/design-system.mjs` refuses literal text, colours and sizes, cut text, capitals, and React Native's own `Text`, `TextInput` and `Pressable`. A fixture in `eslint/fixtures` proves each rule.

- Questions stand under each other in `Questions`, which keeps each with its own answers. `InSight` brings one to the top of the page: the next without an answer, or the first with a problem. It moves each time that `look` is a new object (S07).
- The second tap of a double tap lands on what came in place of the first, so `onceForTwo` (`base/second-tap.ts`) takes it from the filled and the secondary button, Back and a tab on the same spot, and from `ChoiceRow`, `ShortChips`, `ReviewRow`, the head of `MemberCard`, `ListRow` and `ChosenField`, which opens a list, wherever it falls (`ANYWHERE`). A new kind of button, or of row that answers or opens something, does the same. Tick rows take every tap of their own, however fast, but not one that comes right after any of those (`unlessSecond`).
- A group with a `testID` in which a flow looks for one answer has `collapsable={false}`: on Android its rows would otherwise stand beside it.

**To add a component:** write it in its group; add an example to a page in `src/dev/gallery/pages/`; add its name to `INVENTORY` in `pages.test.tsx`. That test then draws it in the 16 cells and checks names and target sizes.

**A question of the form** is drawn by `QuestionField` and by nothing else, a page of them by `FormStep`, the soft checks by `SoftCheckSheet` (`src/design-system/form/`, S11). What is wrong with a question stands under its label, before the answers, so that it is in sight above a long list.

**To add a text:** the key goes in `en.json` and `kn.json`, sorted; a fixed term goes in `glossary.json` and is the key `glossary.<id>`. Record states and answer words are glossary terms. `tools/i18n/check` finds a key that is missing, empty or used in the code but not in the files, and a character that the fonts lack. A changed Kannada text awaits review again by itself; `tools/i18n/report` counts.

**To write a screen:** a view that takes everything by its props, and beside it the component that joins it to its service. The view is what the matrix and the tests draw (S05). What a screen reader says on the pages of the form, in which order and in which language, is in `src/screens/collection/spoken.test.tsx` (S12).

**To add a screen to the matrix:** its component, taking a fixture name, in `src/dev/capture/screens.tsx`, and its line in `e2e/screens/pages.ts` with the states that apply, whether leaders use it, and `everywhere` where its stage wants it on the small phone and on the tablet too (S13). Nothing else changes.

- The route `capture?screen=&state=&fixture=&language=&theme=&textSize=` forces a state through `ForcedStateContext`. It, the gallery and the probe are in test builds only (`metro.config.js`).
- The probe counts clipped texts, targets under 48, broken words, texts with no Kannada, and columns out of place. `tools/phone/screens <profiles> <application id> <folder>` opens every page on a running emulator and fails on any count but 0, and when the probe misses a planted fault (`planted` in `pages.ts` says what it has to count).
- A form file in `data/reference/forms/` has its pages by itself: every step with everything asked, and all its lists, on the Form preview (S11). They are drawn at 320 wide too, in both languages.
- For the look (design-system section 10) without the files of a job: the pictures of the profile `look` stand small in the log of the job `android-emulator (newest)`, and `node apps/mobile/e2e/look/run.ts read <log> <folder>` takes them out (S04).
- The session's look uses the pictures of the profile `look`: Kannada, Light, at Normal and at 200 percent, to the end of the page. Where a page goes on below the display, the probe says how far (`below`), and the driver moves it up and keeps `<name>.2`, `<name>.3` and so on. The end of its report names each page whose end is in no picture: look at that one in another way (S04).
- A page of the test builds speaks to its driver through `src/dev/to-driver.ts`, never with `console`: first `opened <number of the address>`, and after 5 seconds of silence everything once more, each line after the word `again`. A page that leaves itself and comes back takes the number with it (`numberAsked`, S12). `e2e/adb.ts` opens the pages for all drivers. It sends an address a second time only where the phone's own log has no `opened` for it and no crash of the app, and each driver ends with a list of what was sent twice or did not answer at once.
- For a page that did not show the driver prints the end of the phone's log and the names of what stands on the screen. A `restless` line says how often the page's texts, controls and columns changed, and how many went.
