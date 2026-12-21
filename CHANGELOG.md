# Changelog

## 1.1.0 - 2026-12-21

- Added social previews, a canonical URL, local icons and a web app manifest.
- Reduced layout shifts during loading and added compression to the local
  preview. See the [before and after Lighthouse results](docs/AUDIT.md).
- Added [desktop and mobile screenshots](README.md#dashboard-preview) and
  project badges. Standardised ranges and formulas on plain hyphens and
  added an offline check for tracked text.

## 1.0.0 - 2026-12-21

First public version of the [Patna Air Quality Dashboard](README.md).

### Publishing and automated refresh

- Added [GitHub Pages publishing](docs/OPERATIONS.md#publish-to-github-pages)
  for the [Patna dashboard](https://niteshkumarxyz.github.io/patna-air-quality/).
  Pushes to `main`, manual runs on `main` and a six-hour schedule refresh
  the forecast in the runner's checkout. The workflow never commits to Git.
- Required Node 24 tests, a successful download, snapshot validation and
  independent AQI checks before uploading `site/`. A failure keeps the last
  good deployment live.
- Added offline checks for workflow triggers, permissions, pinned actions,
  step order and the upload directory. Documented [monitoring and manual recovery](docs/OPERATIONS.md#monitor-and-rerun).

### Stage 3 build record

| Commit | What it added |
| --- | --- |
| `cdce5a6` | Rolling 24-hour PM2.5 and PM10 estimates on the Indian AQI scale, a 48-hour outlook and comparisons within each 24-hour block. |
| `d6fccd3` | A saved CAMS Global forecast via Open-Meteo and a Node updater that validates the download before replacing the file. |
| `88c6c37` | A loopback preview server for the static site. |
| `07c4780` | English and Hindi views with IST times, a chart, an hourly table, category guidance, source credits and saved-data warnings. |

### Testing and review

- Added offline tests for calculations, the saved forecast, language coverage,
  refresh failures and recovery. Fixed the loading message on tab resume.
- Limited response size, rejected conflicting model data and unsafe numeric
  values, and tightened preview server path checks.
- Updated government links and bilingual guidance, improved chart contrast
  and explained why consistently polluted days have no lower-hour suggestions.

### Documentation

Added setup instructions, a worked example, the [operations guide](docs/OPERATIONS.md)
and the [MIT licence](LICENSE) for the code. Forecast data retains its
[separate terms](README.md#data-credits-and-licences).
