# S04. Design system, language mechanics and the component gallery

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-22. 22 of 22 [A] criteria pass, on the emulators and the iPhone simulator too. Open: one green run of `phone.yml` with all its jobs.

## Goal and why it is needed

**Goal.** One file of named design values; the full component set of the design system, each working in Kannada and English, in light and dark, at three text sizes; the five screen-state pieces; the language mechanics (two key files, formatters, a glossary, CI checks, a review sheet); the adaptive layout primitive; lint rules that stop a screen using its own text, colour or size; a gallery screen in test builds; and a screenshot harness on the CI emulator that every later screen stage reuses.

**Why.** Part 6: the design system is settled and built before any screen, and the gallery "is how the design system is tested". Part 18 Stage 1 is accepted when "every component shows correctly in both languages, both themes and three text sizes". Every later screen stage carries the screen checklist ([design-system](../architecture/design-system.md), section 10), and its [A] lines rest on the harness built here ([test-strategy](../architecture/test-strategy.md), sections 1 and 2).

Requirement codes delivered here: LA1 and LA2 (the mechanics; the in-app controls are S18's); LA3 in part (the adaptive layout primitive; proved on real devices in S21).

## Scope

**In scope.**
- `tokens.ts`: every value of design-system sections 1 to 3, and the list of colour pairs that may be used together.
- Theme provider (Light, Dark, Same as phone; default Light) and text-scale provider (Normal, Large, Extra large, multiplied by the phone's own scale, capped).
- Noto Sans Kannada and Noto Sans, regular and semibold, shipped in the app. One outline icon set as vector files.
- The 38 components of design-system section 4, and the five screen-state pieces of section 5.
- The adaptive layout primitive: a centred column from 320 by 568 up to a tablet.
- Language mechanics: `en.json` and `kn.json` with identical keys, i18next with a bundled plural rule, the app's own date, time and number formatters, the glossary, the fallback rule, `tools/i18n`.
- A device preferences store for device-level settings and flags with no personal data (here language, theme and text size), readable before sign-in.
- Lint rules against hard-coded text, colour, size and text cutting.
- The gallery, in development and preview builds only.
- The screenshot harness, the test-build route that forces a screen's state, and the layout probe on the emulator; the contrast script; the touch-target test.
- Moving the text of S01's placeholder screen into the language files.

**Out of scope.**
- Any real screen: from [S05](S05-welcome-otp-sessions.md). The language choice on Welcome and `member.language` on the server: S05.
- The Language and the Theme and text size screens in Settings: [S18](S18-home-my-entries-settings-shell.md).
- Form behaviour (moving to the next unanswered question, Next and its checks, soft-check sheet, returning to Review): [S11](S11-form-engine-conditions-checks.md) and [S12](S12-household-member-entry-review.md). Components here only hold their own text and layout rules.
- The comparison key and its test vectors: S11.
- Real district and taluk shapes: [S35](S35-map-data-area-figures.md), [S36](S36-map-screen-assignment.md). The step-up proof behind the risky-action sheet: [S19](S19-app-lock-step-up-sign-out-nudges.md).
- The outdoor check, TalkBack with the phone set to English, and LA3 on the device set: [S21](S21-upgrade-speed-phase2-acceptance.md).
- Getting a wording fix to phones: it goes out in a store build ([S29](S29-release-build-pipeline.md); PA-46). A wrong question, option or place name is corrected from the server as data (S10, S14).
- Final brand colours and logo: placeholders until D17. Tablet-specific layouts and a wording editor: after the first release (X03, X04).

## Dependencies and inputs

**Earlier stages.**
- [S01](S01-repo-toolchain-ci.md): the app shell and its three variants; `expo-font`, `expo-localization`, `react-native-svg`, `expo-file-system` and the network-state library already in the binary; Jest and ESLint to extend; Maestro and the `android-emulator` and `ios-simulator` CI jobs; the placeholder screen that gets the gallery button.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Name, logo and colours from the committee (D17, EN1) | The placeholder palette of design-system section 1, the name "Community Census", a plain placeholder mark |
| A native reader for Kannada (OQ-16) | Kannada written in the session, every key marked "awaiting review" in `tools/i18n` |
| A person with a real Android phone and TalkBack; a real iPhone with VoiceOver | Accessibility lint, spoken-name tests and the emulator; the listening checks are [F] rows |
| A visual designer (Part 6 recommends one; not in the plan's hours) | None needed; the values of design-system.md are used as written |

## Read first

- [design-system](../architecture/design-system.md), all ten sections. ADR-0033 (design system) and ADR-0032 (navigation and language) in `docs/decisions/`.
- [system-overview](../architecture/system-overview.md), sections 2 (layers) and 3 (language and text). [screen-map](../architecture/screen-map.md), the Tabs table (for the tab bar).
- [test-strategy](../architecture/test-strategy.md), section 2 (Component, Screenshot matrix, Accessibility, Localisation rows).
- Master plan Part 6 in full; Part 5 (five states, navigation rules, screen sizes); Part 16 test 10.
- `.claude/rules/ui-i18n.md`, `mobile-app.md`, `tests-ci.md`.

## Implementation activities

1. **Tokens.** Write `tokens.ts` with the values under "The values file". Add `tokens.test.ts`, which reads the tables of `docs/architecture/design-system.md` and fails if a colour, size or step differs from the file.
2. **Contrast script** (`tools/design/contrast`): for every declared pair compute the ratio; text pairs need 4.5 to 1, non-text pairs 3 to 1; print a table and fail on any miss. Save the table as a CI artefact.
3. **Fonts.** Add the four static font files with their licence text, loaded through the build plugin so no screen waits for a font. A script checks whether Noto Sans Kannada holds every character of `en.json` plus digits and punctuation. If it does, it is the one family for all text; if not, English text uses Noto Sans and typed text uses Noto Sans Kannada. Record the result in ADR-0033.
4. **Icons.** A small set of 24-point outline icons as vector files (engineering default: Material Symbols Outlined; record the choice and licence). One fixed icon for each of: Draft, On this phone, Sent, Needs attention, success, waiting, error, information.
5. **Device preferences store** (`src/storage/device-prefs/`): one small JSON file in the app's document folder through `expo-file-system`, written to a temporary file and then moved into place. It holds device-level settings and flags with no personal data: here language, theme and text size. Its keys are one typed list in the module; later stages add their flags to that list (S18 a "language not yet sent" flag, S19 whether the alerts prompt was requested, S25 the onboarding step by member ID).
6. **Providers.** Theme: the three choices, default Light, following the phone only on "Same as phone". Text scale: in-app factor 1.0, 1.15 or 1.3, times the phone's scale, total capped at 2.0; tab and top-bar labels capped at 1.3 and wrapped to two lines. Reduced motion: motion is 0 when the phone asks.
7. **Base pieces.** `AppText` (the only way to draw text: takes a key or already-formatted text, a type role and a colour role; never cuts text), `AppPressable` (minimum 48 by 48, spoken name required), `Icon`.
8. **Language mechanics.** i18next with `en.json` and `kn.json`, plural keys ending `_one` and `_other`, a bundled plural rule, and types generated from the key file so an unknown key fails the type check. `setLanguage` applies at once with no restart and saves to the preferences store. A missing Kannada text falls back to English; in test builds it is shown with a marker and counted.
9. **Formatters** (`src/i18n/format/`): date ("19 Dec 2026", "19 ಡಿಸೆಂ 2026"), 12-hour time, always Indian time whatever the phone's zone, numbers grouped as lakh and crore, Latin digits in both languages. Nothing uses the phone's own formatting.
10. **Glossary.** About 40 fixed terms in both languages in `src/i18n/glossary.json` (household, family, member, the four record-state words, the three answer words, sent, on this phone, the pair "Pause access" and "Restore" with the state "Paused" (PA-52), and so on), each with words to avoid. The four tab words are chosen to fit unbroken at 320 wide. Written before any component text.
11. **`tools/i18n`:** `check` (identical keys, equal placeholders, no empty text, every key used in code exists, glossary words-to-avoid); `export-review` (a sheet of key, English, Kannada, prefix, status and the name of a screenshot that shows the key, from the list the harness writes; PA-52); `mark-reviewed` (stores the hash of the Kannada text a native reader checked in `review.json`; a changed text becomes unreviewed again); `report` (unreviewed count by prefix and by source). Both read every source listed in `tools/i18n/sources.yaml`: here the two app files and the server's fallback sentences; later stages add theirs (S05 the SMS text, S10 the form files, S24 the invitation page, S41 the push titles), so no Kannada escapes review (PA-26).
12. **Components**, group by group in the order of the table below, each with its tests and its gallery entry in the same commit.
13. **Screen-state pieces** and a `ScreenStates` wrapper through which a screen declares its five states.
14. **Adaptive layout.** `AdaptiveColumn` inside the screen scaffold: full width with a 16 edge on a phone; a centred column of at most 600 (engineering default) on wider screens; buttons keep their size inside it.
15. **Lint rules** in the app's ESLint set, with fixtures: no text literal in a screen or component; no colour literal, font size, weight, radius or spacing number outside `tokens.ts`; no `numberOfLines` or ellipsis; no upper-casing, italics or letter-spacing; text only through `AppText`, presses only through `AppPressable`; accessibility lint on.
16. **Layout probe**, in test builds only: `AppText` and `AppPressable` report their measured boxes; the probe counts texts whose content is larger than their box or cut by a parent, pressables smaller than 48 in either direction, and words broken across lines (a line that ends inside a word; PA-52). A screen shows the three counts to the harness under fixed test IDs.
17. **Gallery** under a development route group: pages Foundations (colours with their pairs and ratios, type, the conjunct card with ಸ್ತ್ರೀ, ಕ್ಷ್ಮ, ಷ್ಟ್ರ, spacing), one page per component group, States, Formats, Layout. A bar at the top switches language, theme and text size. A button on S01's placeholder screen opens it. Beside it, one route takes a screen, a state (loading, empty, error, offline, too-old version) and a fixture, and opens that screen in that state (PA-52). The production variant registers neither route.
18. **Screenshot harness** (`apps/mobile/e2e/screens/`): a shared Maestro flow that takes a list of pages (each a screen, a state and a fixture, PA-52), sets language, theme and text size through the preferences store, sets the phone's font scale, opens each page, asserts the probe's three counts are 0, and saves an image named by page, language, theme, size and scale, with the keys it shows. A CI job step uploads the images. A change to `kn.json` or to a file in `data/reference/forms/` runs it (form files from S11 on).
19. **Small and wide profiles.** Add to the emulator job a 320 by 568 profile on an Android 7 (API 24) image with 2 GB of memory, and a tablet profile; run the probe on both. Pages marked as leaders' screens are also captured on the small one, Extra large, Kannada (PA-52); S12 runs `enrol-five` on it.
20. **Documents:** the rules file and ADR-0033, as under Documentation updates.

**The values file** (design-system sections 1 to 3; the document is the source, the test in activity 1 keeps them equal).

| Token | Light | Dark | May be used as |
| --- | --- | --- | --- |
| `color.background` | `#FFFFFF` | `#101418` | Screen background; text on a filled control |
| `color.surface` | `#F4F6F8` | `#1B2127` | Cards, sheets, bars |
| `color.text` | `#14181D` | `#EEF1F4` | Text |
| `color.textSecondary` | `#434B55` | `#B7C0CA` | Text |
| `color.border` | `#737C88` | `#8792A0` | Lines and control outlines only; never text |
| `color.brand` | `#0B4F8A` | `#8FC1F2` | Text, icons, the main button's fill, information |
| `color.success` | `#17663A` | `#7FD6A0` | Text, icons, fills |
| `color.waiting` | `#8A4B00` | `#F3C26B` | Text, icons, fills |
| `color.error` | `#A8201A` | `#F5A9A3` | Text, icons, the warning button's fill |

- **Pairs.** Text pairs, 4.5 to 1: each of the six text colours on `background` and on `surface` (12); `background` as text on each of the four fills (4); 16 in all. Non-text pairs, 3 to 1: `border` on `background` and on `surface` (2). The script checks exactly this list, and a component may use no other pair.
- **Type.** `type.title` 22 semibold, `type.heading` 18 semibold, `type.body` 16 regular, `type.label` 16 regular or semibold, `type.question` 18 regular for questions and answers (PA-39: one step larger than first planned). Line height 1.5 times the size. Two weights only.
- **Text scale.** `scale.normal` 1.0, `scale.large` 1.15, `scale.extraLarge` 1.3; `scale.maxTotal` 2.0; `scale.maxBars` 1.3.
- **Space.** `space.xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24, `xxl` 32; `layout.screenEdge` 16; `layout.questionGap` 24.
- **Size and shape.** `size.touchMin` 48; `size.touchGap` 8; `size.choiceRow` 56; `size.icon` 24; `shape.radius` 8; `shape.border` 1; no shadow token exists.
- **Motion.** `motion.ms` 150, and 0 under reduced motion. No motion on a change of form step.
- **Layout.** `layout.minWidth` 320, `layout.minHeight` 568, portrait; `layout.columnMax` 600.

**Components** (design-system section 4). Each takes its text as keys, has a spoken name, and appears in the gallery.

| Group | Components | Count |
| --- | --- | --- |
| Structure | Screen scaffold (safe areas, keyboard, sticky main action, offline-strip slot, practice-banner slot), top bar, tab bar, step header ("Step 2 of 5", with a help "?" button, PA-39), card, list row, bottom sheet, dialog | 8 |
| Actions | Main button, secondary button, text button, warning button, risky-action sheet (reason from a coded list, what will change, a slot for the step-up proof) | 5 |
| Choices | Choice row, tick row, short chips, switch, searchable picker with recent picks | 5 |
| Entry | Text field, multi-line field, number field, date-or-age field (age first; optional day, month, year boxes; no phone date picker), OTP field (one field, six digits, autofill hints), PIN pad | 6 |
| Feedback | Status pill, banner, short notice, empty state, loading shape, counter, figure with its refresh time | 7 |
| Records | Review row, member card (open, and folded to one line with a tick; PA-52), record summary, stacked record comparison | 4 |
| People | Photo or initials | 1 |
| Map | District and taluk shapes (drawn from a small synthetic fixture here), legend with patterns | 2 |
| Screen states | Loading (shape, message after 5 seconds), empty, offline strip, error (what went wrong, what was kept safe, one retry button), success (tick, reference, next action) | 5 pieces |

## Files and modules

- `apps/mobile/src/design-system/`: `tokens.ts`, `theme/`, `text-scale/`, `base/` (`AppText`, `AppPressable`, `Icon`), `components/<group>/`, `states/`, `layout/AdaptiveColumn.tsx`, `probe/`, `icons/`.
- `apps/mobile/src/i18n/`: `en.json`, `kn.json`, `glossary.json`, `review.json`, `index.ts`, `format/`, generated key types.
- `apps/mobile/src/storage/device-prefs/`. `apps/mobile/assets/fonts/`.
- `apps/mobile/app/(dev)/gallery/` (development and preview only). `apps/mobile/e2e/screens/` (shared flow, gallery page list).
- `apps/mobile/eslint/` (rules and fixtures). `tools/i18n/`, `tools/design/contrast`.
- `.github/workflows/ci.yml` (screenshot matrix step, two extra emulator profiles, artefact upload).

## Database changes

None on the server. None in the phone database: the preferences file is not a database and holds no record, name or number.

## API changes

None.

## UI and UX

- **Gallery** (test builds only; not in the screen map). Entry: the button on S01's placeholder screen. Works fully offline. Its five states: loading while fonts and language files load (a shape); empty is shown on the States page; offline shows the strip in the scaffold slot when the network is off; error is the scaffold's error state when a page fails to draw; success is shown on the States page.
- The placeholder screen of S01 now takes its text from the language files.
- **Wording keys added:** `common.*` (buttons, required, try again, back), `glossary.*`, `state.*` (the four record-state words, the three answer words, the five screen states), `format.*` (month names, AM and PM), `a11y.*` (spoken names), `gallery.*`. Every Kannada text is marked awaiting review.
- **Rules every component keeps** (design-system sections 2, 7 and 9): the label sits above a field and stays visible; "required" is said in words; an error sits beside its field with an icon and words and is announced to a screen reader; text wraps and is never cut; nothing is selected in advance unless a screen passes a preset, which shows as a normal selection (PA-39); status is an icon and a word, never colour alone; the main button stays above the keyboard; names accept any script with autocorrect off; text is never changed while it is typed.
- **Platform.** The same on Android and iPhone, except the back gesture, the share sheet, permission prompts and notification settings.

## Security and privacy

- The gallery, the probe and every fixture use synthetic text only, from `tools/synthetic/`. No real name or number appears in a screenshot.
- The preferences store holds device-level settings and flags with no personal data: never a name, a mobile number, an answer or any record content. Here it holds language, theme and text size; S18, S19 and S25 add flags. A lint rule forbids importing it outside the modules on the rule's allow-list (here the providers and the i18n module; a stage that adds a flag adds its module in the same change), so nothing personal can drift into an unencrypted file.
- The gallery and the probe are absent from the production variant, checked in CI.
- Fonts and icons are bundled; the app fetches no font, icon or text from any third party at run time.
- Never log typed text from a gallery field.

## Tests

| Test | Level and tool | Expected |
| --- | --- | --- |
| Tokens equal the document | Jest, `tokens.test.ts` | Every colour, size and step equals `design-system.md` |
| Contrast | `tools/design/contrast` in CI | 16 text pairs in each theme at 4.5 or better; 2 non-text pairs in each theme at 3 or better; table saved |
| Components | Jest with React Native Testing Library, fixture `matrix` (2 languages, 2 themes, 3 sizes) | Each of the 38 components and 5 state pieces renders in all 12 cells, exposes a role and a spoken name in both languages, and declares a minimum size of 48 on every pressable |
| Scale caps | Jest | In-app 1.3 with phone scale 2.0 gives 2.0 for body text and 1.3 for bar labels |
| Reduced motion | Jest | Motion is 0 when the phone asks for reduced motion |
| Language files | `tools/i18n check`, fixtures `missing-key`, `placeholder-mismatch`, `empty-text` | The real files pass; each fixture fails |
| Fallback | Jest | A key missing in Kannada shows the English text, never the key; the test-build marker counts it |
| Formatters | Jest, vector file `format-vectors.json` | Dates, times and numbers match in both languages; a phone set to another zone still shows Indian time; 1234567 shows as 12,34,567 |
| Lint | Jest running ESLint on fixtures | A hard-coded text, a colour literal, a raw font size, `numberOfLines`, upper-casing and a bare `Text` are each rejected |
| Preferences | Jest | A choice survives a restart; a half-written file is ignored and defaults apply |
| Screenshot matrix | Maestro on the Android emulator | Every gallery page in 12 cells at phone scale 1.0, and in 4 cells (2 languages, 2 themes) at phone scale 2.0; each state that applies in Kannada, Light, Extra large: probe counts 0, 0 and 0; images saved |
| Small and wide | Maestro, 320 by 568 profile and tablet profile | Probe counts 0, 0 and 0 in both languages at Extra large; on the tablet the column is centred and no wider than 600 |
| Live switch | Maestro | Language, theme and text size change on the open gallery page with no restart |
| iPhone | Maestro on the simulator | The gallery opens in Kannada, light, Normal; probe counts 0, 0 and 0; the conjunct card is saved as an image |
| Production variant | Jest over the resolved route list | No gallery route and no probe in the production variant |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A long Kannada label does not fit | It wraps to a second line; it is never cut. The probe fails the build if it is. |
| The phone's text scale is 200 percent | Total scale is capped at 2.0; bar labels at 1.3 with two lines; nothing overlaps |
| A key is missing in Kannada | English is shown; CI fails on the key check before it can ship |
| A font file fails to load | The app still opens with the phone's font; a test-build marker shows; CI fails on the missing asset |
| Battery saver turns the phone dark outdoors | The app stays Light unless the member chose Dark or Same as phone |
| The preferences file is damaged | Defaults apply (Kannada is offered first on Welcome in S05; Light; Normal); nothing else is touched |
| The emulator cannot hold a 2.0 font scale or a 320-wide profile | Recorded in ADR-0018; those cells become [F] rows; nothing is skipped silently |
| The probe misreports on one platform | The stage is not TESTED until the probe is fixed or the cells are moved to [F] with the reason written here |

## Acceptance criteria

- [A] `tokens.test.ts` passes: 0 differences between `tokens.ts` and `docs/architecture/design-system.md`.
- [A] The contrast script reports all 16 text pairs at 4.5 to 1 or better and both non-text pairs at 3 to 1 or better, in both themes; the table is saved with the run.
- [A] All 38 components and the 5 state pieces pass their component tests in 12 cells each (2 languages, 2 themes, 3 text sizes).
- [A] Every component exposes a spoken name in Kannada and in English, and every pressable declares at least 48 by 48.
- [A] Every status in the gallery shows an icon and a word; a test fails a status pill given colour alone.
- [A] `tools/i18n check` passes: identical key sets, equal placeholders, 0 empty texts, 0 undefined keys; its three fixtures fail.
- [A] The fallback test passes: 0 raw keys can reach the screen.
- [A] The formatter vectors pass in both languages, including lakh and crore grouping and Indian time on a phone in another zone.
- [A] Each of the six lint fixtures is rejected.
- [A] The screenshot matrix passes on the Android emulator: every gallery page in 16 cells with 0 clipped texts, 0 small targets and 0 broken words, and all images uploaded.
- [A] At 320 by 568 and Extra large the probe reports 0, 0 and 0 in both languages; on the tablet profile the form column is centred and at most 600 wide.
- [A] Language, theme and text size each change on screen without a restart, and survive a restart.
- [A] The gallery opens on the iPhone simulator with probe counts 0, 0 and 0.
- [A] The production variant contains no gallery route and no probe.
- [A] Screen checklist for the gallery: its five states exist; both languages with no hard-coded text; both themes; three text sizes and 200 percent scale in the matrix; every control named; every target at least 48 by 48; it works with aeroplane mode on.
- [A] `tools/i18n report` prints the unreviewed count by prefix, and `export-review` writes a sheet with one row per key, each naming a screenshot that shows it or saying "not pictured".
- [F] A person looks through the saved matrix images and confirms every component shows correctly in both languages, both themes and three text sizes (Part 18, Stage 1, "Accepted when"). Gate G1.
- [F] A native reader checks the conjunct card, the glossary and the gallery's Kannada, and the results are recorded with `mark-reviewed`. Gate G1.
- [F] The gallery is walked with TalkBack on a real Android phone at the largest text size, in both languages. Gate G1.
- [F] The gallery is walked with VoiceOver on a real iPhone. Gate G3.
- [A] `tokens.ts` holds questions and answers at 18 and labels at 16, and `tokens.test.ts` finds 0 text tokens below 16 (PA-39).
- [A] The forced-state route opens a sample screen in each of the 5 states (loading, empty, error, offline, too-old version), each captured in Kannada, Light, Extra large; the route is absent from the production variant (PA-52).
- [A] The probe catches a planted broken word (1 of 1), and the four tab words show 0 broken words at 320 wide in both languages (PA-52).
- [A] The small profile runs Android 7 (API 24) with 2 GB of memory, and a page marked as a leaders' screen is captured on it, Extra large, Kannada (PA-52).
- [A] A change to `kn.json` alone, and one to a file in `data/reference/forms/` alone, each start the matrix (2 of 2; PA-52).
- [A] Progress notes hold the five-point look of design-system section 10 for every gallery page, Kannada, Light, at Normal and 200 percent, all passed (PA-52).

## Completion conditions

- Component names and the rules for using them are in `.claude/rules/ui-i18n.md`.
- Every Kannada text written here is marked awaiting review; none is presented as final.
- The glossary exists before S05 writes its first screen text.
- The harness takes a page list as input, so S05 and every later screen stage adds pages without changing it.

## Documentation updates

- `.claude/rules/ui-i18n.md`: component names; how to add a component, a key and a gallery page; how to run the harness and the forced-state route; the probe's three counts.
- ADR-0033: the font result of activity 3, the icon family, the column width, the probe. ADR-0018 only if a matrix cell could not run in CI.
- `.claude/rules/tests-ci.md`: the commands for the contrast script, `tools/i18n` and the screenshot matrix. `.claude/rules/mobile-app.md`: the preferences store holds device-level settings and flags with no personal data, and a stage that adds a flag adds its key to the typed list and its module to the lint allow-list.
- `docs/FIELD-VERIFICATION.md`: the four [F] rows.
- No table, route or screen-map change (the gallery is not a member's screen).

## Handoff

- **S05** receives the scaffold, buttons, choice rows, number and OTP fields, banner, the state pieces, `setLanguage`, the preferences store, the glossary and the harness.
- **S06** and **S07** receive the error state and the form components. **S11** and **S12** receive the entry and choice components, on which they build form behaviour.
- **S18** receives the theme and text-scale providers for its Settings screens, the tab bar and the status pill. **S19** receives the PIN pad and the risky-action sheet.
- **S21** receives the adaptive column to prove on the device set. **S36** receives the map shapes component and the legend. **S37** receives the stacked record comparison.
- **Every screen stage** receives the screen checklist's tools: the harness, the probe, the lint rules, `tools/i18n`.
- **Stand-ins left in place:** the placeholder palette, name and mark (D17, before G2); Kannada awaiting review (OQ-16: the collection flow before G1, everything before G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D17 | Owner decision before gate G2. Placeholder name, mark and palette until then; a change is a change to `tokens.ts` and must pass the contrast script. |
| OQ-16 | Input with stand-in: Kannada is written here and marked awaiting review. |

## Master plan sections implemented

- Part 6: foundations, components, form rules that belong to a component, language rules, the accessibility standard at component level, "what is delivered".
- Part 5: the five states; four tabs with an icon and a word; one main action as a full-width button; screen sizes (one adaptive layout).
- Part 3: LA1, LA2, LA3 (primitive). Part 16: test 10 for the gallery. Part 18, Stage 1: "the design system and its gallery"; "every component shows correctly".

## Progress notes

- [x] 1 Tokens and the document test
- [x] 2 Contrast script
- [x] 3 Fonts
- [x] 4 Icons
- [x] 5 Device preferences store
- [x] 6 Theme, text-scale and reduced-motion providers
- [x] 7 Base pieces
- [x] 8 Language mechanics
- [x] 9 Formatters
- [x] 10 Glossary
- [x] 11 `tools/i18n`
- [x] 12 Components, by group
- [x] 13 Screen-state pieces
- [x] 14 Adaptive layout
- [x] 15 Lint rules
- [x] 16 Layout probe
- [x] 17 Gallery
- [x] 18 Screenshot harness
- [x] 19 Small and wide profiles
- [x] 20 Documents
- [x] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded (12 pass; 10 wait for CI)
- [x] [F] and [X] criteria entered in FIELD-VERIFICATION
- [x] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. All run in a session on a clean clone: 520 tests of the app and 39 of `tools/`, 0 failed, 0 skipped. `open` waits for CI.

- A1 | pass | 0 differences: colours, type, scales, space, sizes, motion | `npx jest src/design-system/tokens.test.ts` | 8cd217f | none | 2026-12-22
- A2 | pass | 36 pairs, 0 too low: lowest text 6.27 (light) and 8.56 (dark), lowest line 3.90 and 5.14; CI saves the table | `tools/design/contrast` | 8cd217f | none | 2026-12-22
- A3 | pass | 38 components and 5 state pieces on 17 pages, each drawn in 16 cells: the 12, and 4 at a phone scale of 200 percent | `npx jest src/dev/gallery src/design-system/components` | 8cd217f | none | 2026-12-22
- A4 | pass | 0 controls without a name in either language, 0 under 48 by 48 | `npx jest src/dev/gallery` | 8cd217f | none | 2026-12-22
- A5 | pass | 4 statuses, each with its own icon and word; a pill given a colour does not pass the type check | `npx jest src/design-system/components` | 8cd217f | none | 2026-12-22
- A6 | pass | 203 texts, nothing wrong; the 3 fixtures and 6 more kinds of fault are found | `tools/i18n/check`; `uv run pytest ../tools/i18n` | 8cd217f | none | 2026-12-22
- A7 | pass | 0 raw keys: a missing, an empty and an unknown key each show English or "?" | `npx jest src/i18n/translate.test.ts` | 8cd217f | none | 2026-12-22
- A8 | pass | 47 of 47, also with the machine set to New York and to Tokyo | `npx jest src/i18n/format` | 8cd217f | none | 2026-12-22
- A9 | pass | The 6 kinds are refused by 7 fixtures, on the expected lines, and a right component passes | `npx jest eslint` | 8cd217f | none | 2026-12-22
- A10 | pass | The 17 gallery pages in 16 cells each: 272 of 272 shown, 0 clipped, 0 small targets, 0 broken words; the images are uploaded. The job itself is red for one page of S05 that did not open | `tools/phone/screens phone` | f25f96e | run 51245407783, `android-emulator` (newest) | 2026-12-23
- A11 | pass | At 320 by 568, Extra large: 0, 0 and 0 on all 46 pages, in both languages for the gallery. On the tablet 36 of 36 pages with 0 columns out of place | `tools/phone/screens small,tablet` | d64e497; tablet 93e256e | run 51241929568, `android-emulator` (oldest); run 51239361195 (newest) | 2026-12-23
- A12 | pass | On both images all three change on the screen without a restart and are the same after one | `e2e/android/gallery.yaml` | 82439f7 | run 51208580240, `android-emulator` | 2026-12-23
- A13 | pass | On an iPhone 17 with iOS 26.5 the gallery opened with 0, 0 and 0 on 5 of 5 pages (foundations, structure, entry, records, states); 1 min 2 s | `e2e/ios/gallery.yaml` | a13739d | run 51149152528, `ios-simulator` | 2026-12-22
- A14 | pass | Routes in production: 1 of 5, the start screen. The production bundle holds 0 of 4 marks of the gallery, the route and the probe; the preview bundle 4 | `npx jest config`; `tools/phone/production-bundle` | 8cd217f | none | 2026-12-22
- A15 | pass | States, names and targets in Jest; languages, themes, sizes and 200 percent in the matrix, 0 wrong; with the network off the gallery opens and the strip says so | `npx jest src/dev`; `tools/phone/screens phone`; `tools/phone/network-flows` | f25f96e | run 51245407783, `android-emulator` (newest) | 2026-12-23
- A16 | pass | 203 of 203 await review, by 19 prefixes; 203 rows, 135 naming a picture, 68 "not pictured" | `tools/i18n/report`; `tools/phone/screen-keys`; `tools/i18n/export-review` | 8cd217f | none | 2026-12-22
- A17 | pass | 18, 16 and 0 below 16 | `npx jest src/design-system/tokens.test.ts` | 8cd217f | none | 2026-12-22
- A18 | pass | The sample screen in each of its states, Kannada, Light, Extra large, shown with 0 wrong; production lacks the route | `tools/phone/screens phone`; `npx jest src/dev/capture config` | f25f96e | run 51245407783, `android-emulator` (newest) | 2026-12-23
- A19 | pass | 1 of 1 planted word found, and 0 broken words on the page of the tab bar at 320 in both languages, at the first run that has the bar over the full width | `tools/phone/screens small`; `npx jest src/design-system/probe` | d64e497 | run 51241929568, `android-emulator` (oldest) | 2026-12-23
- A20 | pass | Android 7 (API 24) with 2 GB, 320 by 568; the page marked for leaders was taken in Kannada, Extra large | `tools/phone/screens small` | d64e497 | run 51241929568, `android-emulator` (oldest) | 2026-12-23
- A21 | pass | 2 of 2: the push of fb7245e, which changes `kn.json` alone, started `phone.yml` (run 51396425253), and its job on the oldest emulator went through 71 of 71 pages. The push of 3238c36, which changes a file in `data/reference/forms/` alone, started it with all its jobs (run 51490813115); `no-cipher` ran green, and the emulator jobs stood in line behind an earlier run until the next push took their places, so they did not run on that commit. Both paths match the trigger in a test | `uv run pytest ../tools/checks` | 3238c36 | 51490813115 | 2026-12-24
- A22 | pass | Every gallery page was looked at to its end in the emulator's pictures, Kannada, Light, at Normal and at 200 percent, by a session that built none of them: right page, nothing overlapping or hidden, every glyph drawn, buttons visible, wording as planned. The lower ends of the five long pages (foundations, picker, records, states, structure) were seen for the first time | `tools/phone/screens look` | e29548e | 51381225818 | 2026-12-23

What the session saw in a browser. It drew the pages with `react-native-web`, in a copy outside the repository, in Kannada, Light, at Normal and at 200 percent on 320 points. That is not a phone and counts for no criterion. It showed faults that no test had: Latin letters with no weight in the semibold font; "ತಿಂಗಳು" broken in the date field; a full stop alone on a line of the banner; cards that touched; an offline icon pressed together; the text-size switch beyond the edge. All are mended, and the pages were drawn again.

Engineering choices made here, each open to change:

- The matrix is driven over `adb`, not by the shared Maestro flow of activity 18, and waits for the probe's line in the phone's log (ADR-0033). The live switch and the iPhone gallery are Maestro flows. The iPhone opens 5 pages, because its minute costs ten.
- To the sides the probe judges the letters of a text, not its box: a phone gives a text whole pixels, and on the phone of the matrix the box of 36 pages stood 0.7 points beside its card with no letter lost. Letters more than half a point outside are counted as before (4792b9d)
- A fourth profile, `look`, is 360 by 2560 points, so that the session sees each page to its end. The probe also counts columns out of place, which criterion 11 needs, and texts with no Kannada.
- The gallery's examples are the component tests: one definition, drawn in the 16 cells of the matrix.
- Record states and answer words are keys of the glossary (`glossary.*`), not a second list under `state.*`.
- The top bar puts Back above the title, so that a long Kannada title has the full width. The loading shapes do not shimmer. The short notice has no timer of its own.
- The accessibility lint is our own selectors: `eslint-plugin-react-native-a11y` does not run on ESLint 9, and it would not know our pieces.
- `font` is a sixth line of S01's toolchain check, so that a build without its fonts is seen.

Session log (newest first):

- 2026-12-22: after S07's review an iPhone is told what is to be read aloud by itself, which React Native does on Android only (DEF-08, 5fb4189; tested on a component). For FV-S04-04, on the real iPhone: the reason beside a question after Next, the tick with its reference, a trouble, and the words that there is no network are spoken by themselves, each once. The last of them may be heard twice when another page lies underneath.
- 2026-12-22: built, activities 1 to 20. IMPLEMENTED; the ten open criteria need an emulator, a simulator or a CI run.
- 2026-12-22: sign-off review (PA-52): member card, forced states, broken-word count, small profile, session's look. Criteria 3, 10, 11, 13 and 16 rewritten in place, five appended.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): interface wording reaches phones only in a store build.
- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): larger default text (questions 18, labels 16); help "?" on step header. One criterion appended.
