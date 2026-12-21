# Dashboard audit, 21 December 2026

The largest improvement came from keeping the page still while the forecast
loaded. On mobile, cumulative layout shift fell from 0.489 to 0.000. On
desktop it fell from 0.591 to 0.005.

## Lighthouse scores

Each score is out of 100. The baseline was `6358a34` on main. The follow-up
used `35f41ff` with the same saved forecast and model hour (22:30 IST).

| Category | Mobile before | Mobile after | Desktop before | Desktop after |
| --- | ---: | ---: | ---: | ---: |
| Performance | 79 | 100 | 78 | 100 |
| Accessibility | 100 | 100 | 100 | 100 |
| Best practices | 100 | 100 | 100 | 100 |
| SEO | 90 | 100 | 90 | 100 |
| Agentic browsing | 59 | 100 | 56 | 100 |

| Metric | Mobile before | Mobile after | Desktop before | Desktop after |
| --- | ---: | ---: | ---: | ---: |
| First contentful paint | 0.76 s | 0.76 s | 0.20 s | 0.26 s |
| Largest contentful paint | 1.39 s | 1.13 s | 0.37 s | 0.31 s |
| Total blocking time | 0 ms | 11 ms | 0 ms | 0 ms |
| Cumulative layout shift | 0.489 | 0.000 | 0.591 | 0.005 |

## Findings and changes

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

From the repository root, start the preview on the audit port.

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
