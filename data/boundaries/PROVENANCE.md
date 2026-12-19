# Boundary files: provenance and checks

The one place that records where these files came from, what was checked, and how they may be used in this project. `README.md` beside this file came with the files and is kept unchanged.

## How they arrived

- Supplied by the project owner (Avi) on 2026-12-19, as one archive `karnataka_boundaries_all_files.zip` and two loose copies of the district and taluk files. The loose copies are byte-identical to the ones in the archive.
- Every file in the archive is stored here under its original name. The archive itself is not stored, because it would only repeat these files.
- Nothing here was downloaded, generated or altered by a coding session.

## Rules for these files

- **Never edit, replace, re-simplify or regenerate them.** They are the supplied originals. A new version arrives only from the project owner and is recorded here with new checksums.
- Anything the app or server needs in another form (a compact bundle, database rows) is produced by a script under `tools/boundaries/` that reads these files. The output is never written back here.
- Do not download a substitute or a "newer" copy from any source.
- They hold no personal data.

## Checksums (SHA-256)

| File | SHA-256 |
| --- | --- |
| `karnataka_taluks.geojson` | `267dde6db3090229ad84f74554a025e7f4713cffbbbe48f4b99655f421be1264` |
| `karnataka_taluks_light.geojson` | `13a1ad55902937f4ea92aa3da0eab6787901d17181f759c44e1411bacb0af82f` |
| `karnataka_districts.geojson` | `9f96c328dd493649f989a928d421c9293e09451809031a97a88f2003e689e632` |
| `karnataka_districts_light.geojson` | `4ec88d2bcbc433e4fbaa2bc530af3e9645944588e71ab6e3fa30d47bc432fe7b` |
| `karnataka_state.geojson` | `1eec09799dec8fc9042d7f78b3440cf1ff47c5fd4244a929292ec9465387f299` |
| `karnataka_state_light.geojson` | `3c64440b0706a469ce07e1312226278f397b950119e399337bb4a1884b8a43ad` |
| `karnataka_taluks_list.csv` | `315d9d152e4145a98ab03ba22d4f116ac10d0f8dbf0bf507ba2ffc4269f63872` |
| `preview_karnataka_taluks.png` | `88aef2a4d45e053a3bf00e51e6abdbf453c2e082a8b15b29ffb28b6ffcb43ab0` |
| `preview_karnataka_districts.png` | `71108f1d67072bfa0776a05afe6ff8c06bc9d1883dbe093f5de89cab14e8fae9` |
| `README.md` | `b0f6805bd3b9b2d3b1eab3d5b095e2d7ce19917da21ec1c6ffc4b67aa68523d0` |

Check with `sha256sum` from this folder.

## What was checked on arrival

Checked on 2026-12-19 by reading the files with a script (results, not expectations). The checks agree with the facts in master plan Part 13.

| Check | Result |
| --- | --- |
| Feature counts | 240 taluks, 31 districts, 1 state outline, in both the full and the `_light` files |
| Coordinates | Longitude and latitude in degrees; extent 74.086 to 78.588 east, 11.595 to 18.478 north |
| Every taluk tied to a district | Yes. The 31 district names in the taluk layer equal those in the district layer, and each district's `taluk_count` equals its number of taluks |
| Taluk names | 240 different names; no name is used twice in the state |
| CSV against the taluk layer | Same 240 district and taluk pairs |
| Full against `_light` | Same 240 taluks with the same attributes |
| Each taluk lies inside its own district | Yes, in both resolutions (no measurable area outside) |
| Taluks together equal the state outline | Yes, in both resolutions |
| Overlap between taluks | About 0.04 sq km in the whole state |
| Rings closed | All |
| Valid shapes | All 240 taluks valid. **Kolar district and the state outline are not valid** in either resolution: one small nested shell near 78.2634 east, 12.9541 north, about 0.04 sq km |
| Size | Full taluks 5.6 MB, about 253,000 points. `_light` taluks 1.3 MB, about 59,000 points. `_light` districts 0.5 MB, about 23,500 points |

## Things a stage must handle

- **No supplied code covers every taluk.** `taluk_lgd_code` is blank for Cheluru and Manchenahalli. `kgis_taluk_code` and `taluk_name_kgis` are blank for Teradal, Cheluru, Manchenahalli and Arakera. The area table therefore needs its own ID; the supplied codes are attributes, not keys.
- **KGIS codes are text with leading zeros** (for example `0204`, district `02`). A spreadsheet or a careless CSV reader turns them into numbers.
- **Repair before loading into PostGIS.** The Kolar district shape and the state outline need a validity repair. Taluk shapes do not.
- **Seven taluk shapes were not taken as-is from KGIS.** Three were rebuilt (Annigeri, Rabakavi Banahatti, Bangarapet) and four were drawn from village lines (Teradal, Arakera, Manchenahalli, Cheluru). Five more had a part carved out for those (Rabakavi Banahatti, Devadurga, Gauribidanur, Bagepalli, Chintamani). The `source` attribute says which.
- **Former district names are supplied for two districts only:** Bengaluru North (was Bengaluru Rural) and Bengaluru South (was Ramanagara). `kgis_district_name` holds the older KGIS spelling of each district.
- **Many shapes have several parts** (48 taluks, 11 districts), up to 8 parts for one taluk. Drawing and tapping must handle that.
- **The smallest taluks are about 105 to 160 sq km** (Mulki, Alnavar, Teradal, Manchenahalli, Ullal). They are hard to tap at state scale, which is why the plan requires the list beside the map.

## Still not known

These are open in `docs/OPEN-QUESTIONS.md` under OQ-14 and decision D5. Nothing here answers them.

- **Terms of use.** The supplied README names the base source as Karnataka GIS (KGIS, run by KSRSAC, Government of Karnataka), with the copy taken from a public GitHub repository. It states no licence or terms of use, for the source or for the prepared files.
- **Who prepared the files** (rebuilt and drew the seven taluks) is not named.
- **Kannada names** for districts and taluks: none in the files. They are kept separately in `data/reference/places/`, written by a session and awaiting a native reader's check.
- **Whether 240 is the official number of taluks** today. The files hold 240; the master plan could not confirm the official figure.
- Not in the files: hoblis, villages, wards, constituencies.
