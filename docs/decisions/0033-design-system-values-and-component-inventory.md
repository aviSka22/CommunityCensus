# ADR-0033: Design system values and the component inventory

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 6 (foundations, components, form rules, accessibility) and Part 5 (record states in the member's words); D17 (name, logo and colours, an input); settles part of OQ-09
- **Related:** ADR-0016; ADR-0019; ADR-0032; [design-system.md](../architecture/design-system.md); `.claude/rules/ui-i18n.md`; S04

## Decision

- [design-system.md](../architecture/design-system.md) holds every value the plan leaves open: colours by job (section 1), type (section 2), space, shape, motion and icons (section 3), the components (section 4), the five screen states (section 5), form behaviour (section 7) and the screen checklist (section 10). No screen may use a colour, size or gap that is not there.
- Brand colours come from the committee's logo. Until it is supplied, a placeholder palette is used, in light and dark. Every text and background pair in it reaches a contrast of 4.5 to 1 or better.
- Themes: Light, Dark and Same as phone. The default is Light.
- Type: Noto Sans Kannada and Noto Sans, shipped inside the app, in two weights. Sizes 22, 18, 16 and 14, nothing smaller, with a line height of 1.5 or more. Changed 2026-12-21 (PA-39): labels 16 and questions and answers 18, nothing smaller than 16, and the first start offers language and text size together; see design-system.md section 2. The in-app text size multiplies the phone's own scale, and the total is capped at 2.0.
- The component inventory is the table in section 4. It adds to the plan's list the pieces the screens need, among them the screen scaffold, the OTP field, the PIN pad, the risky-action sheet, the map legend with patterns and the stacked record comparison.
- Two records are compared stacked, one above the other, with the differences marked. Side-by-side comparison is not used.
- Status is never shown by colour alone: one fixed icon and a word for each status, and patterns as well as colours on the map.

## Reason

- The plan settles the design system as rules. Without written values and a full inventory, each screen stage would choose its own.
- The app is used outdoors, and a phone's battery saver would otherwise turn it dark in sunlight. So the default is Light, not the phone's setting.
- Two columns of Kannada at the largest text size do not fit a small phone. The smallest layout supported is 320 by 568.
- Italics, synthetic bold, letter-spacing and all-capitals each harm Kannada, and a cut Kannada word can change meaning.
- The logo is an input needed at gate G2. Colours named by job let the work go on without it (ADR-0019).

## Rejected

- Waiting for the committee's logo before building the components. Nothing in a screen names a colour value, so the palette can change without touching a screen.
- Same as phone as the default theme. See the second reason.
- Side-by-side comparison of two records. See the third reason.
- Illustrations, shadows and animation between form steps. Quality here comes from consistency and legibility in Kannada, not from decoration.
- The phone's own date picker. It follows the phone's language, not the member's choice.
- Cutting long text with dots. Text wraps instead.

## What follows from it

- S04 delivers the values as one file, the component set and the gallery. A script checks the contrast of every pair, and a component test checks that every pressable is at least 48 by 48.
- Every stage that adds or changes a screen shows the screen checklist of section 10 as [A] criteria.
- The palette is a stand-in under ADR-0019. Name, logo and colours are an input for gate G2 (D17), and the committee's colours must pass the same contrast script.
- What only a person can judge stays a field check: TalkBack and VoiceOver by ear, sunlight, and older first-time members.

## Found and chosen in S04 (engineering defaults)

- **One family.** The two files of Noto Sans Kannada hold every character of both language files, all of ASCII and the signs the formats use; `tools/i18n/check` proves it on every run. So all text is in Noto Sans Kannada, and Noto Sans is not shipped: two font files instead of four. A character it lacks, in a name typed in another script, is drawn in the phone's own font. The deepest conjuncts measured fit a line of 1.5 times the size.
- **Latin letters of the semibold file.** The font project draws them in the regular weight only (release 2.006), so an English heading had none. `tools/i18n/semibold.py` takes them from Noto Sans SemiBold (`@expo-google-fonts/noto-sans` 0.4.2), which the licence allows; a test compares the ink of every letter in both files.
- **Icons.** Material Symbols Outlined, weight 400, 24 points (Apache 2.0), as paths in `icons/paths.ts`, named by job.
- **Column.** At most 600 wide, centred, on anything wider.
- **The probe.** A test build measures every page itself: each text against its own box and against everything around it, each target against 48, each drawn line against the words of its text, and the centred column. React Native gives the lines and the boxes, so no picture is compared with an older one. The counts stand under the page and go to the phone's log, where the harness waits for them; a page in the log is a name and five numbers. One page with planted faults proves on every run that the probe still sees them.
- **The harness opens addresses over `adb`**, not through Maestro, which would ask for the screen's whole tree at each step. One matrix is about 300 pages now and grows with every screen. Maestro keeps the flows that tap: the live switch and the iPhone gallery.
- **At 200 percent** pieces that stand side by side go under each other (`stacks`), because a long Kannada word needs the full width of a 320-wide phone.
