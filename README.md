# Patna Air Quality Dashboard

[![Publish dashboard](https://github.com/Niteshkumarxyz/patna-air-quality/actions/workflows/pages.yml/badge.svg?branch=main)](https://github.com/Niteshkumarxyz/patna-air-quality/actions/workflows/pages.yml)
[![MIT licence](docs/licence.svg)](LICENSE)
[![Live site on GitHub Pages](docs/live.svg)](https://niteshkumarxyz.github.io/patna-air-quality/)

[Open the dashboard on GitHub Pages](https://niteshkumarxyz.github.io/patna-air-quality/)

Choose one of 12 places in Patna, Bihar. Compare the last 15 complete days,
inspect individual hours and see the next 4-5 days of model estimates.
The English and हिन्दी views use Indian Standard Time (IST). The live site
is scheduled to refresh hourly. Check the download time and warnings.

**All AQI values are PM-only estimates.** The dashboard uses CPCB station
measurements via OpenAQ where available. Forecasts and clearly labelled
fallbacks use CAMS Global via Open-Meteo. For official AQI, visit the
[Central Pollution Control Board (CPCB) dashboard](https://airquality.cpcb.gov.in/ccr/all-india-aqi-portal).

## Dashboard preview

Gandhi Maidan is selected in both views. The Muradpur station hour ending
at 15:00 IST on 22 December 2026 gave a PM-only AQI estimate of 316.
The chart covers 7-21 December. The gap on 14 December means there were
too few readings. Open either screenshot for the full-size view.

| Desktop in English | Mobile in Hindi |
| --- | --- |
| [![English place picker, Muradpur station readings and 15-day AQI chart](docs/screenshot-desktop.png)](docs/screenshot-desktop.png) | [![Hindi place picker, Muradpur station readings and 15-day AQI chart](docs/screenshot-mobile.png)](docs/screenshot-mobile.png) |

See the [mobile and desktop audit](docs/AUDIT.md) for Lighthouse scores
and bilingual browser checks.

## Quick start

Download and extract the repository or use a local checkout. Open the folder
containing this README in **Windows PowerShell**, **macOS Terminal** or a
**Linux terminal**. Use Node.js 24 (24.2 or later in the 24.x line, tested
with 24.13.0). No install or build step is needed.
The included model sample and all tests work without a key. For station data,
supply `OPENAQ_API_KEY` in the updater's environment only. See
[station setup](docs/OPERATIONS.md#station-access).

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
runs on pushes to `main`, manual runs and an hourly schedule (`17 * * * *` UTC).
GitHub can delay or skip runs. See the [request budget](docs/OPERATIONS.md#hourly-request-budget).
After the Node 24 tests pass, the runner downloads fresh Patna data, validates
the saved file and checks the AQI calculations before publishing only `site/`
from `main`. A failed model download or validation stops publication. A station outage
allows a model update with a station-unavailable notice.
The workflow has read-only access to repository contents and never commits.
The sample in Git can be older than the public forecast.

Watch [the published JSON](https://niteshkumarxyz.github.io/patna-air-quality/data/patna.json)
for a new `fetchedAt` after each deployment. GitHub disables scheduled workflows
in public repositories after 60 days without repository activity. To refresh
by hand, open **Actions → Publish dashboard**, enable the workflow if needed,
then select **Run workflow** on `main`. See [monitoring and recovery](docs/OPERATIONS.md#monitor-and-rerun).

## Reading the page

- **Place in Patna** shows the nearest of [six reference stations](docs/PLACES.md)
  and its straight-line distance. Gandhi Maidan is the default. Gandhi Ghat is
  a separate riverfront point. A place represents one fixed point.
- **CPCB station via OpenAQ** shows the most recent usable station hour
  within 12 hours and the latest individual PM readings with their own times.
  The latter can be more recent than a completed hour. Missing PM is shown as
  a dash. The health guidance follows the displayed estimate.
- **CAMS model** supplies the headline when the nearest station is over 8 km
  away or lacks a recent qualifying estimate. Bihta uses a separate grid.
  All other places share the central Patna model. Available station history
  remains visible even if the headline falls back to the model.
- **Daily AQI** uses the preceding 15 complete IST days. Expand hourly history
  to select a day or the partial day. History uses one labelled source throughout.
  Missing stations fall back to model history. Individual gaps remain visible.
- **Next 4-5 days** shows only available model hours after the current model
  time, up to 120. Switch between PM2.5, PM10 (μg/m³) and AQI, use the slider
  or open the table. The actual end time depends on model coverage.
- **Lower pollution hours** compares hours 1-24 and 25-48 separately. Each
  block can show up to three hours with PM2.5 below its median, PM10 at or
  below its median and estimated AQI at most 200. Lower PM2.5 ranks first,
  then lower PM10, then earlier times. If every estimate exceeds 200, the page
  warns about high pollution. A relative low does not guarantee a safe hour.

## How the estimate works

The page uses Unix seconds for calculations and `Asia/Kolkata` for display.
OpenAQ timestamps [mark period ends](https://docs.openaq.org/using-the-api/dates-datetimes).
A station hour ending at midnight belongs to the preceding day. Model samples
use their timestamps. Daily estimates use each day's mean concentrations
directly. Hourly estimates use rolling windows.

1. For each target hour, average PM2.5 and PM10 separately over that hour
   and the preceding 23 hours. CAMS needs all 24 consecutive hours for both.
   For stations, count valid hours independently for each pollutant. At least
   16 are required for each sub-index. If only one qualifies, label it and
   use it alone. IGSC has only PM2.5 listed. If neither qualifies, show a gap.
   Never substitute zeros or interpolate readings. Round each mean once to
   whole μg/m³, with halves rounded up.
2. Find each rounded concentration `C` in the [Indian AQI bands](docs/UNDERSTAND.md#indian-national-aqi-scale).
   For concentration limits `L` to `H` and AQI limits `A` to `B`, calculate
   `A + (C - L) × (B - A) / (H - L)`. Round each sub-index to the nearest
   integer, halves up.
3. Take the higher sub-index. If rounded PM2.5 reaches 251 or PM10 reaches
   431, display **Severe (401-500)**. The [CPCB table](https://airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf)
   gives no upper concentration for that band, so a precise score would
   require an extra assumption.

The model's 24-sample requirement, rounding and Severe range are project conventions.
[CPCB's calculation guidance](https://airquality.cpcb.gov.in/ccr_docs/How_AQI_Calculated.pdf)
requires at least 16 hours per sub-index and at least three pollutants,
including PM2.5 or PM10, for an official overall AQI. This dashboard has only two.

### Worked example from the saved forecast

The original [snapshot](https://github.com/Niteshkumarxyz/patna-air-quality/blob/d6fccd3/site/data/patna.json) at commit `d6fccd3` was downloaded on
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
JSON from the same origin. Only the updater contacts Open-Meteo and OpenAQ.
It uses fixed points in central Patna (25.5941° N, 85.1376° E) and Bihta
(25.56194° N, 84.87000° E) and public station and sensor IDs.

## Project layout

| Path | Contents |
| --- | --- |
| [site/](site/) | Static HTML, CSS, browser modules and the saved forecast. |
| [site/js/](site/js/) | AQI, forecast selection, validation, rendering and both languages. |
| [scripts/](scripts/) | Local preview server, forecast updater and saved-file check. |
| [Pages workflow](.github/workflows/pages.yml) | Offline tests, scheduled refresh, validation and deployment. |
| [test/](test/) and [fixtures/](fixtures/) | Offline tests and synthetic inputs. The saved-file check runs separately. |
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

Station measurements are provided by [CPCB](https://cpcb.nic.in/) through
[OpenAQ](https://openaq.org/). OpenAQ identifies the
[Bihar State Pollution Control Board](https://bspcb.bihar.gov.in/) as station
owner. We align hours, omit flagged or invalid values and estimate PM indices.
See [station records](docs/PLACES.md) and [OpenAQ terms](https://docs.openaq.org/about/terms).
The model licence below applies to the model data only.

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
