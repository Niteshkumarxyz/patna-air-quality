# Stage 5 review

21 December 2026 · Windows · Node 24.13.0 · Baseline `794e2df`

All line numbers refer to the reviewed commit, before edits. The saved forecast was read only.

## Findings and changes

| Priority | Original location | Finding and resolution |
| --- | --- | --- |
| High | `site/index.html:107`, `docs/UNDERSTAND.md:65` | The official station link returned 404. Linked the All India AQI Dashboard from CPCB’s current portal. |
| High | `docs/UNDERSTAND.md:76`, `site/index.html:98` | The notes’ advisory returned 404. Kept the page’s working NCDC PDF, opening at page 10. The protective measures table spans PDF pages 10–11, printed pages 6–7. An offline test now checks that the four shared government links agree. |
| Medium | `site/index.html:155`, `docs/UNDERSTAND.md:54` | The old calculation URL failed default Node certificate validation. With the Windows trust store it redirected to HTTP 200 HTML. Linked the verified direct CPCB PDF. |
| High | `site/js/labels.js:16–19,71–74`, `docs/UNDERSTAND.md:81–84` | Very Poor advice narrowed physical activity to exercise. Satisfactory advice for higher-risk groups omitted prolonged activity and Moderate wording was too narrow. Aligned both languages with the advisory, including morning and late evening at Very Poor. |
| Medium | `site/js/aqi.js:13–15,27–37`, `site/js/snapshot.js:36–39`, `site/js/forecast.js:37–40` | A series of finite values such as `1e308` passed validation, overflowed the sum and left the forecast dereferencing a null estimate. Reject values above `Number.MAX_SAFE_INTEGER` before replacement or display. This is a numerical guard and leaves the Severe band unchanged. |
| Medium | `scripts/refresh.mjs:28–35`, `site/js/snapshot.js:47–65` | The updater buffered an unlimited body and accepted partial HTTP success, explicit API errors or conflicting domain metadata alongside valid arrays. Require HTTP 200, cap decoded input at 64 KiB (sample about 3 KiB), and reject contradictions. The normal response need not echo the domain. |
| Medium | `scripts/serve.mjs:28–34`, `test/serve.test.mjs:25–27` | A linked site root redefined the trusted directory. Reject root symlinks and junctions before resolution. Added raw HTTP traversal cases and real directory link tests. |
| Medium | `site/styles.css:168,180–193` | Chart bars against white measured 2.85:1 and the slider edge against a bar 2.31:1. Darkened the bars to 3.65:1 and added a dark slider border (3.97:1 against teal) with a white rim for Severe bars. |
| Low | `site/index.html:38`, `site/js/app.js:91–94,164–169` | Mixed-language loading and error messages lacked language tags. Marked each language for pronunciation. Replaced invalid block containers inside summary controls with styled spans. |
| Low | `site/js/labels.js:72,80,85,92–96,107`, `docs/UNDERSTAND.md:60` | Simplified the Hindi Moderate label, duration, time conversion, comparison and calculation wording. Made clear that either pollutant can trigger Severe. |
| Low | `test/fixtures/patna.mjs:1`, `test/forecast.test.mjs:5`, `test/refresh.test.mjs:8`, `PLAN.md:19` | Node counted a helper as a passing test. Moved the unchanged module to `fixtures/` and updated both imports and the plan. The original 55 results became 54 named checks before adding regressions. |

## Why the winter view does not rank high-risk hours

`site/js/app.js:85–88` and `site/js/labels.js:40–42,95–97` gave the same empty message for a flat forecast and a day of consistently high pollution. At retrieval all 48 estimates were Very Poor. Highlighting even a relative low could suggest an opportunity for outdoor activity. The [health guidance](UNDERSTAND.md#advice-and-risk-communication) advises avoiding outdoor exertion at Poor. At Very Poor it advises avoiding outdoor physical activity and tells higher-risk groups to stay indoors and limit activity.

Kept the filters in `site/js/forecast.js:10–22,42–45`. Each fresh, complete 24-hour block with every estimate above 200 now gives a warning, its common category or “Poor or worse”, and a pointer to the hourly table. People who must travel can compare both particle levels and the rolling estimate there. Other empty blocks retain the criteria message. No hour is promised safe. Stale, incomplete, failed-read and clock-behind states still suppress comparisons.

## Checks that passed

- **Calculation** · `site/js/aqi.js:1–57`, `docs/UNDERSTAND.md:54–72`. Checked both pollutant columns against [CPCB’s bands](https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf). Its footnote says “2h-hourly”, inconsistent with the [dedicated calculation guidance](https://airquality.cpcb.gov.in/ccr_docs/How_AQI_Calculated.pdf), points 1–4, which specifies 24-hour running averages for PM. Used the latter. CPCB requires 16 hours per sub-index and three pollutants including PM for an official AQI. This two-pollutant model requires all 24 samples, rounds averages and interpolated scores half up and uses the higher score. Severe begins at rounded PM2.5 of 251 or PM10 of 431 and displays 401–500. Completeness, rounding and treatment of the open band are dashboard conventions.
- **Independent check** · `test/saved-aqi.test.mjs:6–51`, `site/data/patna.json:3,91–208,211–448`, `site/js/forecast.js:24–46`. Integer-scaled sums and separate formulas agreed for all 120 rows, including 23 initially unavailable and 97 complete windows. At retrieval T was row 36. Rows 13–36 gave means 132.379… and 136.5, rounded to 132 and 137, then scores 309 and 125. The result was **309, Very Poor**. Rows 37–84 spanned 21 Dec 18:30 through 23 Dec 17:30 IST, T+1 to T+48 inclusive. The last score was 325. Boundary, gap, rollover, stale and expiry tests passed.
- **Containment and recovery** · `scripts/serve.mjs:16–42`, `scripts/refresh.mjs:8–45`, `site/js/snapshot.js:17–66`. Raw and encoded traversal, backslashes, double encoding, malformed escapes, NUL and outside links returned 404. The server binds to loopback and assumes a trusted local checkout. Path checks and opening the file are separate operations, so they cannot guarantee isolation against concurrent local filesystem changes. Fixed endpoint, rejected redirects, timeout, location, units, exact hourly window, rollback and atomic replacement checks held. Failure tests verified bytes, retrieval time, modification time and temporary file cleanup. Validation cannot authenticate plausible false measurements.
- **Rendering and privacy** · `site/index.html:6–13,98–108`, `site/js/app.js:6–19,43–55,100–154,199–209`, `site/js/snapshot.js:3–8`. Text uses text nodes or `textContent`. SVG positions are numeric, links come from fixed constants and the one data fetch is same-origin. No HTML injection sink, analytics, geolocation, visitor storage, personal records, embedded credentials or remote dependencies found. No Actions workflow exists in this stage.
- **Credits** · `site/js/app.js:43–55`, `site/js/labels.js:26–30,81–85`, `site/data/patna.json:13–17`. Checked [Copernicus §5](https://ads.atmosphere.copernicus.eu/licences/licence-to-use-copernicus-products), [Open-Meteo’s licence](https://open-meteo.com/en/licence) and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Both languages retain CAMS, Open-Meteo and licence links, model disclosure, UTC data years, changes and Commission/ECMWF disclaimer with saved results.
- **Browser** · `site/index.html:30–40,87–108,113–147`, `site/js/app.js:121–129,219–248`, `site/styles.css:51–61,107–119`. Checked desktop and 320 px, both languages, visible focus, Tab/Shift+Tab, Enter, Space, arrow and End, slider labels and 48 expanded rows without horizontal page overflow. Checked qualifying hours, high pollution, malformed JSON, stale and expired data using a temporary local preview. Category text contrast against white was at least 6.38:1. Inactive switch text measured 5.55:1. Categories and ranges remain readable without colour.

## External links

Read-only HTTP GETs on 21 December 2026. All 13 distinct final destinations returned **200**. The SVG namespace identifies the XML vocabulary and is never fetched. Checked PDF signatures and read the relevant pages. The API link check did not run the updater.

| Original references | Destinations | Final HTTP |
| --- | --- | --- |
| `docs/UNDERSTAND.md:27,48` | Patna query, Open-Meteo air quality docs, CAMS Global dataset | 200 each |
| `docs/UNDERSTAND.md:54,65`, `site/index.html:107,154–155` | CPCB bands PDF, calculation PDF, [All India AQI Dashboard](https://airquality.cpcb.gov.in/ccr/all-india-aqi-portal) | 200 each |
| `docs/UNDERSTAND.md:76`, `site/index.html:98` | NCDC advisory PDF | 200 |
| `docs/UNDERSTAND.md:91` | API terms, Open-Meteo licence, Copernicus licence | 200 each |
| `docs/UNDERSTAND.md:93`, `site/js/snapshot.js:5–7`, `site/data/patna.json:14–16` | CAMS, Open-Meteo, CC BY 4.0 | 200 each |

## Verification limits

`node --test` passed all 65 checks with junction creation permitted. The restricted Windows sandbox skips the junction subtest on EPERM. No native screen reader, browser-wide traffic capture, native 200% zoom or live deployment was tested. Browser checks used simulated failure states. HTTP success records availability at review time and does not verify individual stations’ live data.
