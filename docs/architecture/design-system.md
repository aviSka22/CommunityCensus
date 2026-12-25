# Design system

The named values, components, screen states and form behaviour every screen uses. Source: master plan Parts 5 and 6. Where this file gives a value the plan leaves open, it is an engineering default (ADR-0033). Built in S04 as a values file, a component set and a gallery; no screen may use a colour, size or gap that is not here. Conventions are in `.claude/rules/ui-i18n.md`.

The aim is a calm, clear, professional app: flat surfaces, generous space, large touch targets, plain words. Quality comes from consistency and legibility in Kannada, not from decoration or animation.

## 1. Colour

Named by job. Brand colours come from the committee's logo; until it is supplied, the placeholder palette below is used. Every text and background pair below reaches a contrast of 4.5 to 1 or better; S04 checks this by script.

| Job | Light | Dark |
| --- | --- | --- |
| Background | `#FFFFFF` | `#101418` |
| Raised surface | `#F4F6F8` | `#1B2127` |
| Text | `#14181D` | `#EEF1F4` |
| Secondary text | `#434B55` | `#B7C0CA` |
| Border | `#737C88` | `#8792A0` |
| Brand and information | `#0B4F8A` | `#8FC1F2` |
| Success | `#17663A` | `#7FD6A0` |
| Waiting | `#8A4B00` | `#F3C26B` |
| Error | `#A8201A` | `#F5A9A3` |
| The screen behind an open sheet, dimmed (nothing is written on it; S04) | `#14181D99` | `#000000B3` |

Status is never shown by colour alone: one fixed icon and a word for each status, and patterns as well as colours on the map.

While a finger is on it, a plain control turns to the raised surface and a filled one to the text colour, so no pair is added (engineering default, S04).

**Themes.** Three choices: Light, Dark, Same as phone. The default is Light, because the app is used outdoors and a phone's battery saver would otherwise turn it dark in sunlight.

## 2. Type

- **Typeface.** Noto Sans Kannada, shipped inside the app. It holds every Latin letter, digit and sign the app writes, so it is the one family for both languages (checked by `tools/i18n/check`; ADR-0033). Two weights only, regular and semibold. No italics, no synthetic bold, no letter-spacing, no all-capitals: each harms Kannada.
- **Sizes.** Title 22, heading 18, reading text 16, labels 16. Nothing smaller than 16. Questions and answers are 18. These are one step larger than first planned, for older members in sunlight (PA-39).
- **Line height** 1.5 or more. The gallery has a card of stacked Kannada conjuncts (ಸ್ತ್ರೀ, ಕ್ಷ್ಮ, ಷ್ಟ್ರ) that proves nothing is clipped.
- **Scaling.** The in-app choice is Normal (1.0), Large (1.15) or Extra large (1.3). It multiplies the phone's own text scale, and the total is capped at 2.0. Tab and top-bar labels are capped at 1.3 and wrap to two lines. The first start offers the language and the text size together, on one screen (PA-39).
- Text wraps. It is never cut with dots, because a cut Kannada word can change meaning.

## 3. Space, shape, motion, icons

- Spacing in steps of 4: 4, 8, 12, 16, 24, 32. Screen edge 16. Between questions 24.
- Touch targets at least 48 by 48 with 8 between them. Choice rows 56 high. A component test checks every pressable.
- One corner radius, 8. Borders 1. No shadows.
- Motion at most 150 milliseconds, only to show that something was saved, sent or missed, and off when the phone asks for reduced motion. None on a change of form step.
- One outline icon family at 24, shipped as a small set of vector files. An icon always sits beside a word.
- Empty states are an icon, a sentence and a button. No illustrations.
- The smallest layout supported is 320 by 568, portrait. One layout adapts up to a tablet: the form stays in a centred column of at most 600 (engineering default) and buttons keep their size.

## 4. Components

Each has a stated purpose, works in both languages, both themes and every text size, and appears in the gallery.

| Group | Components |
| --- | --- |
| Structure | The app's mark with its name (a placeholder until D17; it does not grow with the text), screen scaffold (safe areas, keyboard, sticky main action, slots for the offline strip and the practice banner), top bar, tab bar, step header, card, list row, bottom sheet, dialog |
| Actions | Main button, secondary button, text button, warning button, risky-action sheet (reason, what will change, step-up proof) |
| Choices | Choice row (one answer), tick row (several), short chips, switch, searchable picker with recent picks, the four state chips of My entries (icon, word and number; a second tap shows all again) |
| Entry | Text field, multi-line field, number field, date-or-age field, OTP field, PIN pad |
| Feedback | Status pill, banner, short notice, empty state, loading shape, counter, figure with its refresh time |
| Records | Review row, member card (one person on the Members screen: opens to that person's questions, folds to one line; PA-52), record summary (a household in a list; it opens as a whole), stacked record comparison (records one above the other, differences marked) |
| People | Photo or initials |
| Map | District and taluk shapes, legend with patterns |

Side-by-side comparison is not used: two columns of Kannada at the largest text size do not fit a small phone.

## 5. Every screen defines five states

| State | What the member sees |
| --- | --- |
| Loading | A shape of the content, never a blank screen. A message after 5 seconds. |
| Empty | One sentence on what will appear here and the button that fills it |
| Offline | A quiet strip: "No network. You can keep adding families." Collection is never blocked. The strip scrolls away with the page, because at 200 percent it is as high as the page of a small phone. When the network goes it is seen at once, also on a page that is scrolled down. |
| Error | What went wrong in plain words, what was kept safe, and one button: to try again, or to go on where nothing waits for it |
| Success | A clear tick, the household reference, and the next action |

## 6. Record states in the member's words

| The engine's state | The member sees | Extra line |
| --- | --- | --- |
| Draft | Draft | |
| Saved | On this phone | "Sending now" while a request is in flight |
| Received, Secured, Trimmed | Sent | A trimmed record says its full details are stored safely |
| Held by the server (receipt answer `held`, no later `released` status) | Sent | "With your leader". The collector has nothing to do (PA-34, replacing the PA-26 wording). |
| Any flag the collector must act on | Needs attention | The reason and what to do. Used only for what the collector must do (PA-34). |

Three answer words are fixed in both languages and never mixed: Not asked, Not answered, Not said.

One pair of words is used everywhere for a leader's action on a member's access: the buttons "Pause access" and "Restore", and the state "Paused". Not "Stop" or "Switched off" (PA-44, PA-52).

## 7. Forms on screen

- The label sits above the field and stays visible. Hint text is never the label. A required question says "required" in words.
- The questions of a step are in one scroll. After a one-tap answer the screen moves to the next unanswered question.
- Up to seven choices show as large rows. Longer lists use the searchable picker. In a member card, relation opens a list sheet and gender shows as short chips (PA-52).
- Number questions open the number keypad. Names accept any script, with autocorrect off.
- Date of birth or age: age first, with optional day, month and year boxes. The phone's own date picker is not used, because it follows the phone's language.
- Next is always enabled. Tapped with problems, it scrolls to the first one, shown beside its question in words with an icon, and spoken to a screen reader. A format check runs when the member leaves a field. Soft checks appear as one sheet on Next and can be passed with one tap.
- The main button stays above the keyboard, with nothing kept free under it for the phone's own line at the edge. A page that moves to a question closes a keyboard that writes into another one, so that the question has the whole height. Where the member is typing in that question itself it stays open, and what is wrong stands above the field; where not even that line has room, as with large text on a small phone, it closes too. What is wrong always stands whole in sight, and is spoken once (engineering default, S11).
- Nothing is selected in advance except: the place remembered from the last household; on each member card, gender where the relation implies it and "lives here"; and "Who is answering", set to the head when the head is 18 or over. Each preset is visible and changes with one tap. No other answer is preset (PA-39).
- The first question of a household is "Where are you meeting this family?" (at their home, or somewhere else). It replaces the tick on Review (PA-39).
- Members are one card per person on one screen (PA-52): the name at full width, relation from a list sheet, gender as short chips, age on the number keypad, and that person's other questions below. Only one card is open at a time. A finished card folds to one line (name, relation, age, a tick) and reopens on a tap.
- The sub-community list is one list of large rows, last used first, even past seven choices. Optional questions come last (PA-39).
- Each form step has a help "?" beside its header, opening a short help topic (S50, PA-39).
- Changing an answer from Review returns to Review.
- A double tap on Save makes one record. The second tap of a double tap never presses, answers or opens what has come in place of the first (engineering default, S07). Within 400 milliseconds of a tap a button, Back or a tab takes none on the same spot; a row that answers or opens something takes none anywhere, because the page has moved on. Next still counts right after an answer. Rows to tick take one tap after another, however fast, but not one that comes right after an answer to the question before them (S11). The Saved screen says thank you and shows the member's own count of households (PA-39).
- Leaving a form never asks a question, because the draft is already saved. Nothing times out while a form is open.
- The step header says "Step 2 of 5". From the Place page on a line of its own under the title says in one word how it stands with the location, and opens the sheet that says more. Nothing on the page moves when the word changes (S15).

## 8. Navigation

- Never more than four tabs, each an icon and a word: Home, My entries, Team (leaders only), Announcements. The word on the last tab is "News" in English, because at the largest text size "Announcements" is twice as wide as a tab of a 320-wide phone; the screen keeps its name (engineering default, S04). No side menu. Nothing works only by swiping.
- One main action per screen, as a full-width button at the bottom.
- A Back button on every screen. The phone's own back button and gesture go to the same place; inside a form they go to the previous step.
- The row with the member's photo and name on Home is the one way into Settings, Help, practice and, for the data team, their area.
- The rule that no screen is more than three steps from its tab is kept by design: the district-to-taluk view is one screen with a breadcrumb, and the taluk card is a bottom sheet.
- The app looks and behaves the same on Android and iPhone, except where the phone's own piece is expected: the back gesture, the share sheet, permission prompts and notification settings.

## 9. Accessibility

- The bar is WCAG 2.1 level AA on the whole collection flow.
- Every control has a spoken name in both languages. Reading order runs top to bottom.
- The app works one-handed and in portrait, and never depends on sound or colour.
- Checked by script in every screen stage: labels, order, contrast, target size, both themes, three sizes and 200 percent scale.
- Checked by a person: TalkBack and VoiceOver by ear, including a phone set to English reading Kannada; sunlight; older first-time members.

## 10. The screen checklist

Every stage that adds or changes a screen must show, as [A] criteria: all five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent scale with nothing clipped, in the screenshot matrix (taken on development or preview builds, where screen protection is off; protection itself is proven in S19 on a CI-only preview build that turns it on, and S29 checks the production build; PA-26, PA-49); every control named for screen readers; every target at least 48 by 48; works offline where the screen map says so; its entry in the screen map updated.

**The matrix** (PA-52). A page entry is a screen, a state and a fixture, opened through a test-build route that forces the state.

- Each state that applies to the screen (loading, empty, error, offline, too-old version) is captured at least in Kannada, Light, Extra large. The offline state is also captured at 320 by 568 at 200 percent. A page entry that is there for such a state, as the one for a Save that failed, has it in every cell, and the session looks at it in that state.
- The probe's three counts are 0 on every page: texts clipped, targets under 48 by 48, and words broken across lines.
- A name may end its line after a hyphen, a dash or a slash between two letters. `AppText` draws a space without a width there, because a phone ends no line at a hyphen from Android 8 on. What is kept, searched and read aloud is the name itself.
- Leaders' screens are also captured at 320 by 568, Extra large, Kannada. The small profile is an Android 7 (API 24) image with 2 GB of memory.
- The gallery, the form, and the screens of S13 (the notice, a family that declines, the unfinished households, Home after it) are captured at 320 by 568 and at 800 by 1280, Extra large, in both languages.
- A change to `kn.json`, or to any file in `data/reference/forms/`, runs the matrix (S11's Form preview for a form file).

**The session looks.** Nobody else looks at a screen during the build. Before a stage is TESTED, the session opens each new screen's Kannada, Light picture at Normal and at 200 percent, and records pass or fail on five points in Progress notes: the right screen; nothing overlapping or hidden; every glyph drawn; the main button visible; the wording matches the stage.
