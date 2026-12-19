# Place names in Kannada: districts and taluks

Kannada names for the 31 districts and 240 taluks in `data/boundaries/`. The boundary files hold English names only and are never edited; the Kannada names live here.

| File | Rows | Key |
| --- | --- | --- |
| `district-names.csv` | 31 | `district_name` |
| `taluk-names.csv` | 240 | `district_name` + `taluk_name` |

The key columns hold the English names exactly as they are spelt in `data/boundaries/karnataka_taluks_list.csv`. Join on them. Codes are not repeated here; they stay in the boundary files.

## Where these names came from

- **Written by an AI coding session on 2026-12-19, on the project owner's instruction** to write the Kannada names itself (recorded under decision D5 in `docs/OPEN-QUESTIONS.md`).
- Each name is the place's own established Kannada spelling as the session knows it. They were not produced by spelling out the English letters, and no list was downloaded.
- No official source was consulted. **No native Kannada reader has checked them yet.** The master plan (Part 6) asks for Kannada written by a native speaker, so every name here is awaiting that check and none is final.

## The `confidence` column

| Value | Meaning | Count |
| --- | --- | --- |
| `high` | One well-established spelling; the session is confident of it | 184 taluks, 26 districts |
| `check` | Look at this one first. More than one spelling is in use, the taluk is new, or the name has a special form | 56 taluks, 5 districts |

`other_spellings_or_note` gives the other spellings seen in use, or the reason for the mark. It is there for the person checking, not for the app.

## Things a stage must handle

- **Two taluks share a name with a district.** The taluks Bengaluru North and Bengaluru South (in Bengaluru Urban district) have the same name, in both languages, as the districts Bengaluru North and Bengaluru South. A picker or a card must always show whether an entry is a district or a taluk.
- **Twenty-four districts have a taluk of the same name** (for example Mysuru district and Mysuru taluk). The Kannada is the same for both, by design.
- **One English name does not match its Kannada name by sound:** Shorapur is ಸುರಪುರ.
- **Two taluk names carry a short form in brackets** in the boundary files (KGF, H.D. Kote). The Kannada keeps the same shape. Whether the app shows the short or the long form is a wording choice for the reviewer.
- **Former district names** are given for the two districts renamed in 2025, to support finding a district by its former name.

## Checks done

Run by script on 2026-12-19:

- The 240 district and taluk pairs and the 31 districts match the boundary list exactly; none is missing and none is extra.
- Every Kannada name holds only Kannada letters, spaces, full stops, hyphens and brackets, in normalised form, with no stray spaces.
- A taluk named after its district carries exactly the district's Kannada name.

These checks cannot tell whether a spelling is the right one. Only a Kannada reader can.

## State and divisions

For completeness; the boundary files also name these.

| English | Kannada |
| --- | --- |
| Karnataka | ಕರ್ನಾಟಕ |
| Belagavi division | ಬೆಳಗಾವಿ ವಿಭಾಗ |
| Bengaluru division | ಬೆಂಗಳೂರು ವಿಭಾಗ |
| Kalaburagi division | ಕಲಬುರಗಿ ವಿಭಾಗ |
| Mysuru division | ಮೈಸೂರು ವಿಭಾಗ |

## Correcting a name

- Correct it in the CSV here. Never in `data/boundaries/`.
- When a Kannada reader has checked a name, change its `confidence` to `reviewed`, and add a line to the review record below.
- Hobli, village and ward names are not here. Their source is still undecided (D5).

## Review record

| Date | Who | What was checked |
| --- | --- | --- |
| 2026-12-19 | AI coding session | Written. Not reviewed. |
