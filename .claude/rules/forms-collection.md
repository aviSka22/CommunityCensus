---
paths:
  - "server/app/modules/forms/**/*"
  - "apps/mobile/src/services/form-engine/**/*"
  - "apps/mobile/src/services/collection/**/*"
  - "apps/mobile/src/screens/collection/**/*"
  - "apps/mobile/src/screens/forms/**/*"
  - "apps/mobile/src/screens/data-team/forms/**/*"
  - "apps/mobile/src/services/forms-area/**/*"
  - "data/reference/forms/**/*"
---

# Forms and collection

Source: master plan Part 7. Decision file: `docs/decisions/0014-versioned-forms-bounded-builder.md`.

## Form definitions

- The form is a versioned definition. Every record keeps the version it was made on. The server accepts every version for the whole census.
- Never allowed: deleting a question, changing its type, reusing its code for a new meaning. Options are retired, not removed; a retired option stays in old records.
- A version can be withdrawn from new use. It is never deleted.
- Mandatory applies only to households started after the change takes effect.
- One simple condition per question: show only when one earlier question has, or does not have, a chosen answer.
- A Kannada and an English label are both required before a question can be published.
- A form already open on a phone finishes on the version it started with.
- Reports must be able to tell "not asked" from "not answered".

## The questions

- The first release asks only the questions in Part 7. Do not add a question, even a useful one. Future expansion is not permission to collect more.
- Core questions change only with an owner's approval. Form version 1 is the Part 7 questions with the plan's three additions, until the committee's form freeze (decision D4) settles the final content.
- A phone that meets a form version it does not understand uses the last version it does. Collection is never blocked by a form.
- No Aadhaar, card numbers, health questions or photographs.

## The collection flow

- Five steps: consent, place, household, members, review. The first question, on step 1, is "Where are you meeting this family?"; "somewhere else" takes no location reading (PA-39). Form steps show "Step 2 of 5". On-screen behaviour is `docs/architecture/design-system.md` section 7.
- The head typed in the household step becomes member 1, already filled in. "How many people in the family?" comes before the people, shown as one card per person, one open at a time (PA-52). "Who is answering" is asked at the end of the members step, preset to the head when 18 or over. Only three answers are ever preset: that one, gender from the relation, and "lives here" (PA-39).
- Every answer is written to storage as it is given. Leaving a form never asks a question, because the draft is already saved.
- Nothing times out while a form is open.
- A sent household is finished: nothing is added to it or changed from the phone; a person found later is a new entry (OQ-29 option A, PA-39).
- If the family does not agree to be counted, nothing about it is stored. The app shows the remembered village with a Change button and adds one to that village's declined tally.
- The app never removes a draft by itself, at whatever age. Three acts of the member take one away: Save closes it, a confirmed decline erases it, and so does Discard after a dialog that names the family (how: `offline-sync.md`). A saved record can never be discarded. The change of one can be given up on its page, and one in which nothing was changed goes when it is left (S18).
- Each household stores its consent record: time, notice version, the two answers, the adult who answered, the collector. The store refuses to save one without a yes to being counted, or without the number of the notice (`consent_missing`), whatever a screen forgot.
- Hard checks block Next with the reason beside the question. Soft checks warn, can be passed with one tap, and flag the record.
- Names are the only free typing in the core form. Number questions open the number keypad.
- Text is normalised (NFC, trimmed, spaces collapsed) at Save, never while typing. Same-name and duplicate checks use the shared comparison key, which has one set of test vectors for the phone and the server.

## Location

- Attempted only while a form is open, for up to a minute, and only when the family is met at their home (PA-39). Never between households.
- The rule is Off, Try or Required, for the state or per district. A missing location never blocks saving. Under Required the collector gives a reason and the record is flagged.
- No page, name for a screen reader, address, log or error says where a family is. A page says how near the reading is, and nothing more (`src/navigation/location.test.tsx`).

## Conventions added during implementation

- **The flow service** (`src/services/collection/`) is the only caller of the record store from the collection screens (S07). It says which page stands and what was answered; a page shows that, calls the flow's acts and decides nothing. A new page is one more name in `pages.ts` and one more view, not a route.
- **Screens get the form from `CollectionProvider`** (`useFlow`, `useCollection`) and never import the app's one form, `app-form.ts` (S12): practice gives them another one (S20). The form asks for no role; `eslint/boundaries.mjs` refuses the import.
- **An act** (`acts.ts`) is a function from what the draft holds to what it holds next. The same act makes what the screen shows and what the storage gets, so it says what it sets, gives the same when it is done twice, and returns its argument where it changes nothing: then nothing is written. No act does anything while Save runs, nor while the village of a refusal is asked (`desk.isOpen()`). What an act or a step has not changed stays the same object in the state, so a long part of a page can be a `memo` of what it says, as the lines of Review are.
- An answer that is tapped is written at once, typed text one second after the last key or when its field is left. What cannot be written waits in its order, no newer answer stands in for an older one, and the member is told; nothing goes on to the next page before it is written. The page changes in the same order, as its draft does, so Try again ends where the tap would have led (S13).
- **Each answer is written with the question that it answers** (`Position`), in one transaction, and a draft opens again there (S13). A step to another page puts it at the beginning of that page. A change from Review stands at Review, where it opens again. Nothing else moves it.
- Somebody can sign in during any wait of the flow, and the form is then closed. So whatever is needed after a wait is read before it, and the outcome is shown only while the same form is open (`desk.form === form`).
- **Member 1 is the head.** The first letter of the head's name makes that person. The draft holds the name once, on them; the household's question reads and writes it there, and the engine writes it under both codes at Save. Content that holds it with the household (a draft of Phase 1, a record that is opened again) goes through `withHeadOnce`. The head's relation is fixed, they cannot be removed, and nobody else can be the head.
- "How many people" is no answer. It sets the cards, at most 99 (engineering default), and takes only cards from the end on which nothing was answered; what the form chose in advance does not count.
- **What the form chose in advance** is an ordinary answer with a mark in the draft (`presets`). Any answer to that question takes the mark off, and a new relation changes the gender only while its mark stands. No mark reaches a record.
- Who is answering stays in the draft while that person cannot answer: gone, or under 18 beside a grown-up. It counts only when they can, so an age that is typed again loses nothing.
- `lastPlace()` is the one source of the remembered place: that of the newest saved household or open draft. `lastSubCommunity()` is the one of the choice that stands first in its list.
- A soft check that was passed is not asked about again while its answers stand and the form is open. It is not in the draft: one that is opened again asks once more at Save.
- **Add household** (`start`) opens a new form, or the list where households are unfinished (stage `choose`, S13). `startNew`, `resume(id)` and `discard(id)` lead on from there; Add next household on Saved is `startNew`. A new draft is made after all else was read, so an opening that fails leaves none. A form in which nothing was given is no household, and goes when the list is read.
- A draft stays with its version whatever becomes of that version. One that this build cannot draw stands in the list and says so, and can be neither opened nor discarded there.
- A refusal is never written down: No to being counted puts `null` in place of an earlier yes. Next then asks for the village (stage `declining`), and so does Back, once, where it leads out of the form. Confirm alone counts the family and erases the draft, both or neither, and what cannot be done now is not done later (S13).
- **Without a yes a draft opens on the notice**, nowhere behind it (`opensAt`): the app can end between a No and Confirm, and what the family had said is not shown again.
- What takes a while in the flow runs in `desk.alone`, one thing at a time, so that a second tap finds nothing to do.
- The remembered place counts only once the member goes on from it with Next. While a new one is half chosen there is no place at all, in the draft neither.
- **Nobody saves a place that no row shows.** The place of an unfinished household can leave the list, or be retired, before the member comes back to it. Then what is still offered of it stands in the rows, the first empty one says why (`isPlaceGone`), and neither Next nor Save goes on. The draft keeps the old one until another is chosen, so one that the list has back stands again. Only the change of a saved household keeps the place that it names (S14).
- A place is chosen with `PlaceRows` (`place/`), on its own page and for a family that declined. What is chosen for the count alone never reaches the draft.
- Below 50 MB free (`LOW_SPACE_BYTES`, an engineering default) a sheet warns before a form opens. Neither little space nor a phone that cannot tell stops a form.
- **A page of questions** is a `FormPage` (`src/screens/collection/`), which gives `FormStep` what the flow holds; a page without a question of the form (the meeting place, the place) is a `StepPage`. Both take the help "?", the trouble and the way back from the same place. What an answer says is put in words by `useFamilyWords` and by nothing else (S12).

**The location on the phone (S15).** `src/services/location/` has the rule of a place (`ruleFor`: its district's, else the state's, else Try), one attempt (`look`: a minute at most, `TRY_SECONDS`, which no route sends) and the one line to the phone itself (`platform.ts`; `eslint/boundaries.mjs` refuses another).

- `locating.ts` of the flow says when: the family is met at home, its form is in front, and a district stands on the Place page or was gone on from. It follows the state of the form. So whatever ends the form, or puts another app over it, ends the looking too, and a new way out has nothing to call.
- The draft holds the rule, the best reading and the state (`putLocation`). That is no work on the household: a draft that was only opened stays as old as it was, and the remembered place too. Behind the Place page the rule stays as it was, whatever the server sends.
- `finalLocation` alone turns that into what the record says: the reading, or `rule_off`, `no_reading` or `permission_refused`; `met_elsewhere` under every rule; and under Required the reason that the member chose, `no_signal_indoors`, `permission_refused` or `entered_later`, with the flag `location_missing`. The server compares none of it with the rule, so a change is proven on the phone.
- The system asks once, behind the page Why we ask for location (stage `explaining`), and nobody where every rule is Off.
- A change of a saved household keeps the location of its record (`savedLocation`) and never looks (S16).
- In tests `FakeLocation` is the phone. `appOn` stands under Off until a test sets `world.rules`, and `openForm` until it is given a `rule`.

**A family that may be counted already (S15).** What is found is asked about on a page of its own (stage `duplicate`), after Next on the household questions and before Save writes; `duplicates.ts` of the flow says when.

- **On this phone**: `phoneMatches` of the record store, by the number or by the comparison key of the head's name, from the table `household_key`. That only repeats what drafts and records say, so each write of a draft and each Save changes it in the same transaction (`record-store/household-keys.ts`), and a household never matches itself. Save looks only for a number and a name that Next has not looked for: a wait between the tap and the writing would let a sign-in stop a household that is being saved.
- **On the server**: `createOnlineCheck` (`src/services/duplicates/`). It is asked once for each number, when the field is left, or at Next where it was not. Next waits for the answer three seconds at most, and Save for none. Every failure is silent. The number stands in the body of the request and nowhere else.
- What the member has passed is asked about again only when something else is found, or after a restart. Passing the same number is passing the soft check `mobile_on_phone`; neither the same name nor the server's yes puts a flag into the record.
- A lookup that fails says so once and holds nobody.
- The change of a saved household asks the server nothing, and offers no "The same family" (S16). Practice gets an `askOnline` that answers null (S20).

**The form engine** is `src/services/form-engine/` (S11): functions without a state, which import nothing of React Native. A definition and the answers go in; out come what is asked (`buildView`), what is wrong (`checkField`, `checkStep`, `checkAll`), what is preset (`presets`) and what the record says (`finalAnswers`).

- Hard checks: `mandatory_missing`, `age_over_120`, `date_in_future`, `mobile_not_ten_digits`, `no_head`, and `not_a_number` and `not_a_date` for what a type cannot hold. Soft checks, whose codes are also the flags of the record: `family_over_15`, `head_under_18`, `same_name_twice`, `mobile_on_phone`.
- A new check needs its words in both languages (`check.hard.*`, `check.soft.*`) and a case that raises it and one that does not in `checks.test.ts`. A rule of the comparison key needs a line in its vectors file, which both languages read.
- A question that is not asked counts nowhere: not in a check, not in a condition, not in the record. Its answer stays in the draft and is back when the question is.
- Only `answer-types.ts` and `QuestionField` tell the types of questions apart, and a test holds that. A new type is a row in the table of each.
- A form that is not understood to its last key is not used at all. `usableVersion` always finds one to begin with; `newerNotUnderstood` says which wait for a newer app.

**Form files and the server's part (S10)**: `data/reference/forms/` (its README has the format, and the steps from a change to every phone), `server/app/modules/forms/`, ADR-0057.

- **The commands**, `tools/ops/forms`, or `entry forms` in the image: `sheet`, `validate`, `load [--withdrawn]`, `publish <number> --starts-at <time with zone>`, `withdraw <number>`, `test-group <member ID> on|off`, `load-base`. Each change is one transaction with one audit entry and no word of the form in it; the same command again changes nothing. Exit code 2 is a refusal with its code, 1 a database that is away.
- **A committed form file is frozen**: its hash stands in `tests/forms/test_first_phase.py`. A new rule for files is a code in `RULES` of `validate.py`, with its test (a test counts them).
- **Every write to the five tables** goes through `publish.py` and takes `hold_form_lock` first, so that change numbers are committed in their order. The database allows only the columns and steps that the data dictionary names.
- **What was read** by a native speaker stands in `apps/mobile/src/i18n/review.json` under `form:<name of the wording>` (`labels.py` gives the names), what the lawyer passed in `legal-review.json`. The server reads both from the image.
- **The location rule** (S15): `data/reference/forms/location-rules.json` and `location-rules check|apply`, which alone write `location_rule`, under the same lock and with numbers of the same sequence. A phone hears of rules, never that one is gone, so a district that leaves the file gets the state's rule as a row of its own. `load-base` brings the state's first rule, Try, so the places are loaded before the form. The register keeps a record's reading with its accuracy and time, or the reason for none, and the flag `location_missing` with the others: nothing on the server asks what the rule was.
- **`GET /v1/reference/forms`** gives each changed version as it stands now, always with its text, and each changed location rule. The marker covers both, so both come from one statement, and no page holds a rule that is newer than a version it leaves out. A phone that learns that its member is in the test group begins again from marker 0; on `bad_marker` too. S14's lists follow the same pattern.
- **A record that names no form version, or one that is not loaded**, is held as `unreadable` with the code `form_version_unknown` (`is_loaded`, asked in `batch.py` before the first lock). A test that sends records calls `load_form(database)` first; `sync_world` does.

**The versions of the form on the phone (S10)**: `src/services/form-engine/definitions/` keeps them, `src/services/reference/` asks the server for them.

- **`localStore.forms()`** is what the open file holds, and never null. Where no file is open, or a file could not be changed or read, it is the form in the app: neither a step nor a question to the server that fails keeps anybody from collecting.
- **Which version**: `usableVersion(localStore.forms(), now)` for a form that is begun, `forms().get(number)` for one that was begun before, whatever became of that version. Nothing else chooses.
- **`bundled.ts`** is version 1 as text. `tools/phone/bundled-form <file>` writes it, nobody by hand; a test compares it with the file.
- **A page from the server** is stored whole or not at all: each text against its hash, then every row and the marker in one transaction. From marker 0 the server names every location rule, so one that it has not named by the last page goes with that page, and holds until then (S15).
- **Reference data is asked for in the run** (S17, PA-33): when the answer to a check-in on the session names something newer (`services/sync/reference-run.ts`), and at no other time. What asks is a function in `services/reference/`: in the name of who is signed in, it keeps each page as it comes, and never rejects.
- **In tests** the server is `FakeForms` (`definitions/testing.ts`), for the whole app `phone.reference`. A test of the whole app calls `loadPages()` (`dev/whole-app.ts`) outside its tests and below its mocks, because loading the pages for the first time can take longer than a test may, and waits with `until(…)`, which ends with its test; a loop that waits by itself goes on beside the next one. On the emulator: `tools/phone/form-version-flow`, after `entry-flows`.

**The places on the phone (S14)** are `src/services/places/`. The app's one list is `places` in `app-places.ts`, and what the member chose before is `localStore.recentPlaces()`.

- **A `PlaceRow`** is one place of any level, with the names of what it lies in. The form's `state.place` is one. `placeOf(place)` gives the four IDs that a record carries, and null while only a district, a taluk or a hobli is chosen: then the draft holds no place either (`keepPlace`). `placeLine` and `outerLine` (`place.ts`) and `parentLine` (`place/words.ts`) put a place in words, and nothing else does.
- **IDs alone leave the service.** A row number belongs to this one file. A retired place is found by its ID for ever, and by a search never; nor is anything that lies in one (`IS_OFFERED`).
- **The list is a copy**, beside the members' files and on a connection of its own. It holds nothing of a member, so it may be replaced, as nothing else on the phone may: by another list or a later version that came with the app, and where it is damaged (`file.ts`).
- **A change from the server** (`update.ts`) is put aside page by page and applied in one transaction with its version. What would break the list is refused whole. Whatever goes wrong with it, the list of before stays, and neither a question nor a page of the form waits for it.
- **A search** goes along an index over the word keys (`search.ts`), and its test reads the query plan and the time. Both were measured on the made-up list, so do it again when the real one comes.
- **The four rows** are `PlaceRows` (`src/screens/collection/place/`), for the Place page and for the village of a family that declined. A row opens `SearchPicker`, which never holds more than thirty rows (`MOST_MOUNTED`).
- **In tests**, `carriedList(...sql)` cuts a small list out of the app's own and changes it, `startPlaces` opens one on a `PhoneFolder`, `placesIn(…)` is a list in memory for a test that is not about places, and `FakePlaces` is the server. They need the app's file: `tools/load-places/build-bundle`.
