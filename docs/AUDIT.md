# Dashboard audits, 21-22 December 2026

The station dashboard scored 99 for mobile performance and 100 for desktop.
It kept the low layout shift of the earlier model-only dashboard.

## Lighthouse scores

Each score is out of 100. On 21 December, the baseline (`6358a34`) and
v1.1 (`35f41ff`) used the same saved forecast and model hour (22:30 IST).
On 22 December, v1.2 (`3309685`) and the patched version (`0efcc33`) used
the same six-station Pages snapshot from `2026-12-22T11:58:55.551Z`.
Compare changes within each pair as the data and page content differ.

| Profile and version | Performance | Accessibility | Best practices | SEO | Agentic browsing |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mobile baseline | 79 | 100 | 100 | 90 | 59 |
| Mobile v1.1 | 100 | 100 | 100 | 100 | 100 |
| Mobile v1.2 | 97 | 100 | 100 | 100 | 100 |
| Mobile v1.2.1 | 99 | 100 | 100 | 100 | 100 |
| Desktop baseline | 78 | 100 | 100 | 90 | 56 |
| Desktop v1.1 | 100 | 100 | 100 | 100 | 100 |
| Desktop v1.2 | 100 | 100 | 100 | 100 | 100 |
| Desktop v1.2.1 | 100 | 100 | 100 | 100 | 100 |

| Profile and version | First contentful paint | Largest contentful paint | Total blocking time | Cumulative layout shift |
| --- | ---: | ---: | ---: | ---: |
| Mobile baseline | 0.76 s | 1.39 s | 0 ms | 0.489 |
| Mobile v1.1 | 0.76 s | 1.13 s | 11 ms | 0.000 |
| Mobile v1.2 | 0.79 s | 1.72 s | 181 ms | 0.000 |
| Mobile v1.2.1 | 0.78 s | 1.63 s | 116 ms | 0.000 |
| Desktop baseline | 0.20 s | 0.37 s | 0 ms | 0.591 |
| Desktop v1.1 | 0.26 s | 0.31 s | 0 ms | 0.005 |
| Desktop v1.2 | 0.22 s | 0.45 s | 0 ms | 0.005 |
| Desktop v1.2.1 | 0.22 s | 0.46 s | 0 ms | 0.005 |

## Findings and changes

### Station dashboard, 22 December

The browser discovered the place and station modules late and built two
collapsed tables on every render. It also calculated rolling estimates for
all 15 days and the partial day. Preloading both modules, grouping rows by
IST day in one pass and waiting until a table opens cut mobile blocking
time by 65 ms in these runs. The 15 daily bars still render immediately.
Transfer was 50,321 bytes after the change, including 23,638 for the JSON.
The stylesheet still blocks first paint. Desktop largest contentful paint
varied by 0.01 s.

### Model dashboard, 21 December

- The disclosure and method appeared above the fold before the forecast
  arrived, then moved down. They now appear with the first result or error.
  The loading message remains visible while the request is pending.
- The browser had to discover four module imports through the entry script.
  Module preload links now start those requests earlier. The small stylesheet
  still blocks the first paint to keep the layout styled from the start.
  The app still requests the saved JSON after its modules load.
- The preview sent uncompressed text and disabled the back/forward cache.
  It now compresses larger text responses when the client accepts gzip and
  requires cache revalidation. Total transfer fell from 58,278 to 22,011
  bytes in both profiles. GitHub Pages controls its own response headers.
- The page lacked a meta description. The HTML now includes one, the
  canonical Pages URL and social metadata. The share image uses no current
  readings and does not load during a normal dashboard visit.
- Lighthouse reported no failing accessibility or best practices checks
  in either profile. Automated checks cannot establish full accessibility.

## Reproduce the measurements

These are single local runs in English using Lighthouse 13.9.1, headless
Chrome 159 on Windows and simulated throttling. The default mobile profile
used 412 × 823 CSS pixels and the desktop preset used 1350 × 940. The
audit used the [preview server](../scripts/serve.mjs) on loopback port 8181.
Timings vary with machine load and the saved forecast's age. No production
deployment was measured.

For station runs, use a disposable copy of the project. Replace only its
`site/data/patna.json` with [the published JSON](https://niteshkumarxyz.github.io/patna-air-quality/data/patna.json).
Run `node scripts/check-snapshot.mjs`, verify station coverage and check
that Gandhi Maidan shows a station estimate. Hold that file fixed for both
profiles. The published file changes over time. From the copy's repository
root, start the preview on the audit port.

```sh
node --input-type=module -e "import { previewServer } from './scripts/serve.mjs'; previewServer().listen(8181, '127.0.0.1')"
```

In a temporary directory in a second terminal, run these optional checks
with Chrome installed. The first run of npx may download Lighthouse.

```sh
npx --yes lighthouse@13.9.1 http://127.0.0.1:8181/ --chrome-flags="--headless --disable-extensions" --output=json --output-path=./mobile.json
npx --yes lighthouse@13.9.1 http://127.0.0.1:8181/ --preset=desktop --chrome-flags="--headless --disable-extensions" --output=json --output-path=./desktop.json
```

## Browser checks

### Station dashboard, 22 December

Headless Chrome captured the [README previews](../README.md#dashboard-preview)
at 1280 px in English and 412 px in Hindi. Both show Muradpur's 15:00 IST
station hour and the latest readings at 15:30 IST. Checked both languages
at 320, 412 and 1280 px with the 24 history rows and 108 forecast rows
expanded. No horizontal page overflow. Checked the 7-21 December IST dates,
attribution and licence, visible Tab focus on the place picker, bilingual
error on a blocked JSON request and recovery via Retry. No physical phone
or native screen reader was used.

### Model dashboard, 21 December

In headless Chrome, English and Hindi fit at 320, 390 and 1360 CSS pixels
without horizontal scrolling, including the expanded 48-row table. Checked
visible keyboard focus, language switching, slider endpoints, table toggling,
IST dates across midnight, model disclosure, attribution and licence links.
Normal page requests stayed on the preview origin.

Blocking the JSON request showed the bilingual error, official link and Retry.
Unblocking it and retrying restored the forecast. A simulated clock change
showed the stale warning and suppressed comparisons. Advancing past coverage
hid the chart and table and retained the credits. No native screen reader or
physical phone was used.
