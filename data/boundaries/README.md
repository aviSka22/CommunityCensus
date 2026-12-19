# Karnataka boundaries: 240 taluks, 31 districts, state outline

All files are GeoJSON in WGS84 (EPSG:4326), longitude/latitude. Taluks, districts and the state outline share exactly the same edges, so they line up with no gaps or overlaps between layers.

| File | What it is | Size |
|---|---|---|
| karnataka_taluks.geojson | 240 taluks, detailed (about 5 m accuracy) | 5.6 MB |
| karnataka_districts.geojson | 31 districts, detailed | 2.3 MB |
| karnataka_state.geojson | State outline, detailed | 0.6 MB |
| *_light.geojson | Same three layers simplified to about 100 m, for web and mobile maps | 1.3 / 0.5 / 0.1 MB |
| karnataka_taluks_list.csv | Attribute table of the 240 taluks | |

## Taluk attributes
- taluk_name: English name (modern spelling)
- taluk_name_kgis: name as written in the KGIS source (blank for the 4 newest taluks)
- taluk_lgd_code: Local Government Directory sub-district code (blank for Cheluru and Manchenahalli; no code found)
- kgis_taluk_code: KGIS 4-digit taluk code (DDTT)
- district_name, district_former_name, district_lgd_code, kgis_district_code, division
- area_sq_km: area of the full-resolution polygon
- source: how that polygon was made

## Where the boundaries come from
1. Base layer: Karnataka GIS (KGIS, run by KSRSAC, Government of Karnataka) taluk, district and village boundaries, last edited 2021-2022 (downloaded from kgis.ksrsac.in/kgis/downloads.aspx; copy taken from github.com/One-Health-ARTPARK/geography-data).
2. The KGIS taluk layer has 233 taluks. Three taluks were missing from it but present in the KGIS district and village layers: Annigeri, Rabakavi Banahatti and Bangarapet. They were rebuilt as the part of each district not covered by other taluks.
3. Four taluks created after that KGIS release were drawn from KGIS village boundaries:
   - Teradal: its 9 villages in the LGD list, carved out of Rabakavi Banahatti.
   - Arakera: carved out of Devadurga; villages chosen by the Survey of India sub-district boundary and checked against the LGD village list.
   - Manchenahalli: carved out of Gauribidanur; villages chosen by the Survey of India sub-district boundary.
   - Cheluru: carved out of Bagepalli and Chintamani; villages chosen by the Survey of India sub-district boundary.
   The areas of Arakera, Manchenahalli and Cheluru match the Survey of India figures within 2 km². Survey of India has no polygon for Teradal yet.
4. Districts and the state outline were made by merging the taluks.
5. District names are current: Bengaluru South (renamed from Ramanagara, May 2025) and Bengaluru North (renamed from Bengaluru Rural by the state cabinet, July 2025). Former names are kept in district_former_name.

## Caveats
- Boundaries are for mapping and analysis, not legal use. Inter-state borders (for example Belagavi and Maharashtra) follow KGIS.
- The 4 newest taluks follow village lines, but their exact legal boundary may differ slightly from the gazette notification.
- Taluk boundaries in the KGIS source overlap or leave gaps of a few metres in places; these were left as they are.
