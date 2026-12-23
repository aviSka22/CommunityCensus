# Places

The lists from which the server's areas and the app's places are made (S14). The boundary files in `data/boundaries/` hold English names only and are never edited; the Kannada names, the IDs and the other names live here.

| File | Rows | Key |
| --- | --- | --- |
| `district-names.csv` | 31 | `district_name` |
| `taluk-names.csv` | 240 | `district_name` + `taluk_name` |
| `area-ids.csv` | 272 | `level` + `district_name` + `taluk_name` |
| `aliases.csv` | 219 | the place + the alias |
| `lower/<list>.csv` | one file for each list of hoblis, villages and wards | `area_id` |
| `earlier-test-places.csv` | 22 | `area_id` |
| `VERSION` | one number | |

The columns `district_name` and `taluk_name` hold the English names exactly as they are spelt in `data/boundaries/karnataka_taluks_list.csv`. Join on them. Codes are not repeated here; they stay in the boundary files.

Every file is UTF-8 with commas and one line of column names. `changed_in` is the version of the last change to a row: a phone that has version 4 asks for the rows above 4. `VERSION` is the highest number given so far.

A name holds letters of the two scripts, digits, spaces and `. , ( ) - / & '` only, in the normal form NFC. A joiner may stand after a virama. Anything else is refused.

## `area-ids.csv`: the fixed IDs

The IDs of the state, the 31 districts and the 240 taluks: `level`, `district_name`, `taluk_name`, `area_id`, `changed_in`. `tools/load-places/make-ids` made them once, in S14. **An ID here never changes**: records, roles, counts and the map hold it.

## `aliases.csv`: other names

Names by which a district or taluk is also found. They are searched and never shown. Columns: `level`, `district_name`, `taluk_name`, `alias`, `kind`, `source`, `changed_in`.

| `kind` | What it is |
| --- | --- |
| `former_name` | A name that the place had before |
| `older_spelling` | Another English spelling, in use now or earlier |
| `short_form` | As K.R. Pet |
| `kn_variant` | Another Kannada spelling, or a longer Kannada name |

| `source` | Where it is from | Rows |
| --- | --- | --- |
| `boundary_files` | The boundary files as supplied: the two former district names in English, and each KGIS spelling that differs | 89 |
| `session_awaiting_review` | Written by an AI coding session and **not checked by a native reader**: the former names in Kannada, the Kannada spellings that `other_spellings_or_note` lists, older English names and short forms | 130 |
| `reviewed` | Checked by a native reader | 0 |

## `lower/`: hoblis, villages and wards

One file for each list, named after it. A list is called `karnataka-<number>` when it is an official one and `synthetic-<number>` when it is made up. There is no official list yet (decision D5), and nobody fills the gap from elsewhere.

| Column | Meaning |
| --- | --- |
| `level` | `hobli`, `village` or `ward` |
| `district_name`, `taluk_name` | As above |
| `hobli_name` | For a village or ward: the `name_en` of a hobli of the same taluk in the same file. Empty for a hobli. A row without its hobli is refused, because a record always names one. |
| `name_en`, `name_kn` | Both are required |
| `source_code` | The code of the place in its source, if it has one |
| `area_id` | Its ID for ever. Empty in a new row: the tool gives it one. |
| `status` | `active` or `retired`. **A row is never taken out.** A place that is gone is retired; one that moves to another hobli is retired and added again as a new row. |
| `changed_in` | Empty in a new row |

**`synthetic-1` is made up**, for development and test only. `tools/synthetic/places` writes it: 30,000 rows under the real taluks, always the same. Git keeps it out, every hobli in it is called "Sample", every source code begins with `SYN-`, and the live server refuses it.

`earlier-test-places.csv` holds the 22 made-up places that test builds offered before there was a list (S07). They come with every made-up list, as retired places, so that a record made then still shows its village.

## Where the names of districts and taluks came from

- **Written by an AI coding session on 2026-12-19, on the project owner's instruction** to write the Kannada names itself (recorded under decision D5 in `docs/OPEN-QUESTIONS.md`).
- Each name is the place's own established Kannada spelling as the session knows it. They were not produced by spelling out the English letters, and no list was downloaded.
- No official source was consulted. **No native Kannada reader has checked them yet.** The master plan (Part 6) asks for Kannada written by a native speaker, so every name here is awaiting that check and none is final.

## The `confidence` column

| Value | Meaning | Count |
| --- | --- | --- |
| `high` | One well-established spelling; the session is confident of it | 181 taluks, 26 districts |
| `check` | Look at this one first. More than one spelling is in use, the taluk is new, or the name has a special form | 59 taluks, 5 districts |

`other_spellings_or_note` gives the other spellings seen in use, or the reason for the mark. It is there for the person checking. Those in Kannada letters stand in `aliases.csv` too, so that a search finds them; they are never displayed.

`high` does not mean checked, and it does not mean no other spelling exists. A second AI review on 2026-12-19 found the same kinds of variant among rows marked `high`. The native reader must read all 271 names, not only the marked ones.

## House style, for the reviewer to confirm or change

- A name that ends in a consonant sound is written with the final virama where that form is common in print (ಬೀದರ್, ಔರಾದ್, ಹುಮನಾಬಾದ್, ಶಹಾಬಾದ್). Local administration often writes these without it (ಬೀದರ). The reviewer chooses one style and applies it to every such name.
- Names ending in "-ur" are written with the final vowel (ಕಡೂರು, ಮಾಲೂರು), with one exception marked `check` (ಹುಲಸೂರ).
- Short forms keep full stops and one space (ತಿ. ನರಸೀಪುರ, ಎಚ್.ಡಿ. ಕೋಟೆ). The reviewer may prefer ಹೆಚ್.ಡಿ. ಕೋಟೆ.
- Two-part names are written with a space, not a hyphen (ರಬಕವಿ ಬನಹಟ್ಟಿ).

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

## Correcting a name, or adding a list

1. Correct the CSV here. Never in `data/boundaries/`. A new list is a new file in `lower/`, with `area_id` and `changed_in` empty in every row. When its source sends the list again, what changed is worked into the same file and each row keeps its `area_id`; a file that lost them is refused. When a Kannada reader has checked a name, change its `confidence` to `reviewed`, and add a line to the review record below.
2. `tools/load-places/stamp` gives each new row its ID, each row that phones must hear of the next version, and that number to `VERSION`. It can be run again. A name that was only marked as reviewed needs no new version, because no phone holds the mark.
3. `tools/load-places/check` says what is wrong, beside the files as they were committed before. CI runs it too. Then commit.
4. Each server takes it with `places load <list>`, a command of the image (`ops/image/entry`), or from a checkout with `tools/load-places/load <list>`. Phones get it at their next contact, and the next build of the app carries it (`tools/load-places/build-bundle`).

The server refuses files that are older than what it has, files that lost a row of the list that it has, and a change that is not stamped: phones would never hear of it.

## Review record

| Date | Who | What was checked |
| --- | --- | --- |
| 2026-12-19 | AI coding session | Written. Not reviewed. |
| 2026-12-19 | A second AI review, during the planning revalidation | Found no spelling it could call wrong with confidence. Raised leads on about twelve rows; four more rows were marked `check` and the house style above was written down. Not a native review. |
