---
paths:
  - "apps/mobile/src/design-system/**/*"
  - "apps/mobile/src/screens/**/*"
  - "apps/mobile/src/i18n/**/*"
---

# Design system, language and accessibility

Source: master plan Parts 5 and 6.

## Design system

- No screen may use a colour, size or gap that is not in the named values file.
- Colours are named by job: brand, surface, text, border, success, waiting, error, information.
- Text sizes: title 22, heading 18, reading text 16, labels 14. Nothing smaller than 14. Line height 1.5.
- Spacing in steps of 4: 4, 8, 12, 16, 24, 32. Screen edge 16. Between questions 24.
- Touch targets at least 48 by 48 with 8 between them. Choice rows 56 high.
- One corner radius. Flat surfaces, thin borders, almost no shadow. One outline icon family, one size, always beside a word.
- Motion is short and only shows that something was saved, sent or missed. Off when the phone asks for reduced motion.
- Light by default; dark follows the phone or the member's choice. Both come from the same named values.
- A new component is added to the gallery in the same change.

## Every screen

- Defines five states: loading (a shape of the content, a message after 5 seconds), empty, offline (a quiet strip; collection is never blocked), error (what went wrong, what was kept safe, one button to try again), success.
- Works in both languages, both themes and at the largest text size.
- Status is never shown by colour alone: an icon and a word every time.

## Forms on screen

- The label sits above the field and stays visible. Hint text is never the label.
- Up to seven choices show as large rows. Longer lists use the searchable picker with recent picks on top.
- A required question says "required" in words. An error appears beside its question, in words, with an icon.

## Language

- No text is written inside a screen. Every word comes from the Kannada and English files. The language can be switched at any time.
- Kannada is written first, by a native speaker, in everyday spoken words. It is not machine translated. Any Kannada produced in a coding session is a placeholder: mark it as awaiting native review (OQ-16) and never present it as final.
- Text wraps to a second line. It is never cut with dots, because a cut Kannada word can change meaning.
- Dates show as day, month, year. Large numbers group as lakh and crore.
- Text follows the phone's scaling up to double size without clipping, plus the in-app Normal, Large and Extra large.

## Accessibility

- The bar is WCAG 2.1 level AA on the whole collection flow.
- Contrast: text 4.5 to 1 or better; large text and icons 3 to 1 or better.
- Every control has a spoken name for TalkBack and VoiceOver in both languages. Reading order runs top to bottom.
- The app works one-handed and in portrait, and does not depend on sound or colour.

## Conventions added during implementation

None yet.
