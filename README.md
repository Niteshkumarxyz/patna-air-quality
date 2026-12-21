# Patna Air Quality Dashboard

[![Publish dashboard](https://github.com/Niteshkumarxyz/patna-air-quality/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Niteshkumarxyz/patna-air-quality/actions/workflows/pages.yml)
[![MIT licence](docs/licence.svg)](LICENSE)
[![Live site on GitHub Pages](docs/live.svg)](https://niteshkumarxyz.github.io/patna-air-quality/)

[Open the dashboard on GitHub Pages](https://niteshkumarxyz.github.io/patna-air-quality/)

Compare particle levels in Patna, Bihar, now and over the next 48 hours.
The page works in English and हिन्दी and shows times in Indian Standard Time (IST).
The live forecast is scheduled to refresh every six hours. Check the download
time and any warnings.

**This is a model-based, PM-only estimate of Indian AQI.** It uses the
Copernicus Atmosphere Monitoring Service (CAMS) Global forecast via Open-Meteo.
It does not report official station AQI. For monitored readings, use the
[Central Pollution Control Board (CPCB) dashboard](https://airquality.cpcb.gov.in/ccr/all-india-aqi-portal).

## Dashboard preview

These examples show the saved forecast for 21 December 2026 at 22:30 IST.
Open either screenshot for the full-size view.

| Desktop in English | Mobile in Hindi |
| --- | --- |
| [![English dashboard showing the model estimate, advice and 48-hour chart](docs/screenshot-desktop.png)](docs/screenshot-desktop.png) | [![Hindi dashboard showing the estimate, advice and data sources](docs/screenshot-mobile.png)](docs/screenshot-mobile.png) |

See the [mobile and desktop audit](docs/AUDIT.md) for Lighthouse scores
and bilingual browser checks.

## Quick start

Download and extract the repository or use a local checkout. Open the folder
containing this README in **Windows PowerShell**, **macOS Terminal** or a
**Linux terminal**. Use Node.js 24 (24.2 or later in the 24.x line, tested
with 24.13.0). There are no packages to install, build steps or API keys.

Check Node, run the offline tests and start the preview.

```sh
node --version
node --test
node scripts/serve.mjs
```

Open [the dashboard](http://127.0.0.1:8080/) in a browser while the server is
running. Opening the HTML file directly skips the HTTP server the page needs.
Press **Ctrl+C** in the terminal to stop it. If you see `EADDRINUSE`, port
8080 is busy. Reuse an existing Patna preview or stop your own conflicting
server before trying again.

The included forecast may be out of date. To replace it with a new download,
run the following in a second terminal in the same folder, then reload the page.

```sh
node scripts/refresh.mjs
```

Only the local refresh needs internet access. It updates the local JSON file on
success. See [operations](docs/OPERATIONS.md) for validation and recovery.

## Publishing

[Publish dashboard](https://github.com/Niteshkumarxyz/patna-air-quality/actions/workflows/pages.yml)
runs on pushes to `main`, manual runs and a six-hour schedule (`17 */6 * * *` UTC).
After the Node 24 tests pass, the runner downloads fresh Patna data, validates
the saved file and checks the AQI calculations before publishing only `site/`
from `main`. A failure in any of these steps leaves the last good site live.
The workflow has read-only access to repository contents and never commits.
The sample in Git can be older than the public forecast.

Watch [the published JSON](https://niteshkumarxyz.github.io/patna-air-quality/data/patna.json)
for a new `fetchedAt` after each deployment. GitHub disables scheduled workflows
in public repositories after 60 days without repository activity. To refresh
by hand, open **Actions → Publish dashboard**, enable the workflow if needed,
then select **Run workflow** on `main`. See [monitoring and recovery](docs/OPERATIONS.md#monitor-and-rerun).

## Reading the page

- **Current estimate** shows the category, hourly PM2.5 and PM10 concentrations
  in μg/m³, general guidance and advice for higher-risk groups. The model time
  tells you which hour the values describe. The download time tells you when
  the file was retrieved.
- **Next 48 hours** lets you switch the chart between either particle size and
  AQI, move an hour slider or expand the full table. The first entry is one
  hour after the current model hour.
- **Lower pollution hours** compares hours 1-24 and 25-48 separately. Each
  block can show up to three hours with PM2.5 below its median, PM10 at or
  below its median and estimated AQI at most 200. Lower PM2.5 ranks first,
  then lower PM10, then earlier times. If every estimate exceeds 200, the page
  warns about high pollution. A relative low does not guarantee a safe hour.

## How the estimate works

The page selects the latest model hour at or before the device clock. It
uses Unix seconds for calculations and `Asia/Kolkata` for display.

1. For each target hour, average PM2.5 and PM10 separately over that hour
   and the preceding 23 hours. Require all 24 consecutive samples. A missing
   value makes the estimate unavailable. Round each mean once to whole μg/m³,
   with halves rounded up.
2. Find each rounded concentration `C` in the [Indian AQI bands](docs/UNDERSTAND.md#indian-national-aqi-scale).
   For concentration limits `L` to `H` and AQI limits `A` to `B`, calculate
   `A + (C - L) × (B - A) / (H - L)`. Round each sub-index to the nearest
   integer, halves up.
3. Take the higher sub-index. If rounded PM2.5 reaches 251 or PM10 reaches
   431, display **Severe (401-500)**. The [CPCB table](https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf)
   gives no upper concentration for that band, so a precise score would
   require an extra assumption.

The 24-sample requirement, rounding and Severe range are project conventions.
[CPCB's calculation guidance](https://airquality.cpcb.gov.in/ccr_docs/How_AQI_Calculated.pdf)
requires at least 16 hours per sub-index and at least three pollutants,
including PM2.5 or PM10, for an official overall AQI. This dashboard has only two.

### Worked example from the saved forecast

The original [snapshot](site/data/patna.json) at commit `d6fccd3` was downloaded on
21 December 2026 at `12:12:12.528 UTC`. The latest model hour was 17:30 IST
(row 36, counting from zero). That hour alone had PM2.5 of 103.6 and PM10 of
107.1 μg/m³. The estimate uses **rows 13-36 inclusive**.

| Pollutant | 24-hour mean (μg/m³) | Rounded | Sub-index calculation |
| --- | ---: | ---: | --- |
| PM2.5 | 3,177.1 ÷ 24 = 132.379… | 132 | 301 + (132 - 121) × 99 ÷ 129 → **309** |
| PM10 | 3,276 ÷ 24 = 136.5 | 137 | 101 + (137 - 101) × 99 ÷ 149 → **125** |

The higher score gives **309, Very Poor**. This is a historical example.
The [independent test](test/saved-aqi.test.mjs) checks whichever file is
currently saved.

## Freshness and failures

The browser checks the saved file on load, on return to the tab and when you
retry a failed read. It advances the displayed hour using the saved samples.
Reloading the page never downloads a new forecast from Open-Meteo.

| Situation | What the page does |
| --- | --- |
| Download older than 12 hours or device clock behind the download | Shows a warning and hides lower-hour comparisons. |
| Fewer than 48 future hours remain | Marks gaps in the table and hides the chart and comparisons. |
| Outside the usable time window | Shows the last dated estimate and marks the forecast unavailable. |
| First file read fails | Shows a bilingual error, Retry and a link to official readings. |
| Later read fails | Keeps the validated data in memory with a warning and hides comparisons. |

If the updater fails, the previous file and its download time stay intact.
The page continues to show the age of that download.

## Limitations

The [global model](https://open-meteo.com/en/docs/air-quality-api) has roughly
45 km resolution and three-hourly native output. Hourly values cannot capture
street-level traffic, indoor exposure or every local dust event. Forecasts
change, rolling averages can lag sudden changes and other pollutants such as
ozone can drive a higher station AQI. The [health guidance](docs/UNDERSTAND.md#advice-and-risk-communication)
is general. The page cannot assess individual medical risk.

## Privacy

The dashboard collects no visitor data. It uses no tracking, cookies,
geolocation or visitor profiles. The browser loads the site and its saved
JSON from the same origin. Only the updater requests data from Open-Meteo,
using fixed Patna coordinates (25.5941° N, 85.1376° E).

## Project layout

| Path | Contents |
| --- | --- |
| [site/](site/) | Static HTML, CSS, browser modules and the saved forecast. |
| [site/js/](site/js/) | AQI, forecast selection, validation, rendering and both languages. |
| [scripts/](scripts/) | Local preview server, forecast updater and saved-file check. |
| [Pages workflow](.github/workflows/pages.yml) | Offline tests, scheduled refresh, validation and deployment. |
| [test/](test/) and [fixtures/](fixtures/) | Offline tests and synthetic inputs. One test also reads the saved forecast. |
| [docs/](docs/), [AGENTS.md](AGENTS.md) and [CHANGELOG.md](CHANGELOG.md) | Research, test and review records, operations, contributor instructions and version history. |

## Eight stages with Codex

Nitesh Kumar built this project with Codex.

| Stage | Record |
| --- | --- |
| 1. Understand | [Patna data sample, user needs and sources](docs/UNDERSTAND.md) |
| 2. Plan | [Architecture, test plan and acceptance criteria](PLAN.md) |
| 3. Build | [Implementation and original commits](CHANGELOG.md#stage-3-build-record) |
| 4. Test | [Offline and browser checks](docs/STAGE-4.md) |
| 5. Review | [Findings, fixes and verification limits](docs/REVIEW.md) |
| 6. Document | [Operations and release checklist](docs/OPERATIONS.md) |
| 7. Ship | [GitHub Pages deployment and rollback](docs/OPERATIONS.md#publish-to-github-pages) |
| 8. Automate | [Scheduled refresh and recovery](docs/OPERATIONS.md#monitor-and-rerun) |

## Data credits and licences

The code is licensed under [MIT](LICENSE). The forecast data keeps its own
[CC BY 4.0 licence](https://creativecommons.org/licenses/by/4.0/) and
[Copernicus terms](https://ads.atmosphere.copernicus.eu/licences/licence-to-use-copernicus-products).
See [Open-Meteo's data licence](https://open-meteo.com/en/licence) and the
[non-commercial free API terms and rate limits](https://open-meteo.com/en/terms).

Contains modified [Copernicus Atmosphere Monitoring Service (CAMS)](https://atmosphere.copernicus.eu/)
information (2026) via [Open-Meteo](https://open-meteo.com/). We converted times
to IST, averaged particle concentrations and estimated AQI. Neither the European
Commission nor ECMWF is responsible for any use of these data.

**Author** Nitesh Kumar (GitHub [Niteshkumarxyz](https://github.com/Niteshkumarxyz))
