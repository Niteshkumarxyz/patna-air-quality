# Patna Air Quality Dashboard | Plan

**Stages 1–2 cover research and planning only.** Everything below about software, tests and deployment is proposed. [Understand](docs/UNDERSTAND.md) records the live sample, sources, bilingual disclosure, health guidance and numerical conventions.

## Architecture

A scheduled Node 24 job downloads one Patna forecast. Git stores the last validated JSON. GitHub Pages serves a static directory containing that file and the dashboard. Each browser reads the same local snapshot, derives the current estimate and next 48 hours, and displays them in English or Hindi. No backend, build tool, packages, external fonts, tracking or user input about health or location.

### Planned files

| Path | Responsibility |
| --- | --- |
| `docs/UNDERSTAND.md`, `PLAN.md`, `AGENTS.md` | Evidence, delivery plan and contributor rules. These are the only initial files. |
| `site/index.html`, `site/styles.css` | Semantic mobile layout, visible source notice, keyboard access and six labelled categories. |
| `site/js/app.js`, `site/js/labels.js` | Load data, switch language, render states, advice and an accessible hourly table. |
| `site/js/snapshot.js`, `site/js/aqi.js`, `site/js/forecast.js` | Shared validation, rolling PM sub-indices, time selection, freshness and comparisons. Pure ES modules. |
| `site/data/patna.json` | Last successful download, normalised and versioned. |
| `scripts/refresh.mjs`, `scripts/serve.mjs` | Node built-ins for updating data and serving only the site on localhost for preview. |
| `test/*.test.mjs`, `test/fixtures/` | Offline tests and synthetic data with fixed clocks. |
| `README.md`, `docs/OPERATIONS.md` | Usage, methods, deployment, incident response and rollback. |
| `.github/workflows/pages.yml` | Test, refresh, persist and deploy with GitHub Actions. |

### Snapshot and recovery

- Use the [tested query](docs/UNDERSTAND.md#one-live-request) with one past UTC day and four days including today. Record schema version, successful retrieval time (`fetchedAt` in UTC), requested and returned coordinates, source and licence links, domain, units and an ordered list of `time` (Unix seconds), `pm2_5` and `pm10` triples. Store the whole window so time can advance between downloads.
- Check HTTP success, parseability, expected location near Patna, GMT, units, array lengths and strictly hourly spacing. Require finite non-negative values and all 120 rows, with at least 23 prior samples and 48 future samples around the retrieval hour. Reject nulls, duplicate times, truncated data and older snapshots. Do not store raw response headers or environment data.
- Fetch with a timeout. Validate in memory, write a sibling temporary file and rename only after validation. On timeout, rate limit, malformed response or write failure, clean up the temporary file, exit unsuccessfully and preserve the previous JSON and its timestamp byte for byte. Seed one validated file before first publication.
- Use relative URLs under the Pages repository path. Revalidate the local JSON on load and when the page becomes visible again. Recompute the view at each hour boundary. If a reread fails, retain the last validated in-memory view with a warning. If even the first local read fails, show a bilingual error, retry control and official link. A failed upstream refresh should leave the previously deployed site available.

### What visitors see

1. **Now / अभी** — Patna, estimated Indian AQI and category, general and higher-risk advice, hourly PM values with units, and clearly distinct model and download times. Keep the PM-only model disclosure and source links visible beside the result. Offer an English / हिन्दी switch and update the page language, accessible names and all messages together.
2. **Next 48 hours / अगले 48 घंटे** — Select the latest sample at or before the browser clock as T. Show T+1 through T+48 hours in chronological order with IST date and time, hourly PM and the rolling estimate ending at each point. Use epoch arithmetic and format in `Asia/Kolkata`. Preserve minutes across midnight. Use the [calculation rules](docs/UNDERSTAND.md#proposed-calculation-for-this-dashboard) for every row. Never substitute a US or European index.
3. **Lower pollution hours / कम प्रदूषण वाले घंटे** — For each successive 24-hour block, compare hourly PM2.5. Highlight up to three times below that block's median PM2.5 with PM10 no higher than its median and rolling AQI at most 200. Sort by PM2.5, then PM10, then earlier time. Explain the comparison and keep the category and advice alongside it. This is a relative ranking, with no medical threshold implied by the median. If none qualify, say so and retain the forecast.
4. **Saved data** — Proposed cadence is every six hours. Flag downloads older than 12 hours as stale and always show their age. Hide suggestions if stale, a read failed, coverage is incomplete or the clock appears earlier than retrieval. Show only supported estimates and mark gaps. Outside coverage, replace “now” with the last dated estimate and show forecast unavailable. Never move old data forward or label it current.

### Publication and maintenance

- Select GitHub Actions as the Pages source. Test changes read-only on pull requests. Publish from trusted `main` on push or manual dispatch. Add a manual refresh option and UTC cron `17 */6 * * *` in stage 8. Use a shared concurrency group to serialize production updates. [Scheduled runs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) can be delayed or disabled.
- On refresh, run offline tests and the updater, recheck the saved file, then commit only a changed `site/data/patna.json` with the Actions bot. Never force a push. Stop on conflict or failure and surface the failing step in the run summary. The next run can retry. Keep the last deployment intact.
- Upload only `site/` from the validated revision and [deploy the Pages artifact](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) in that same workflow. [Bot pushes do not trigger branch-based Pages builds](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site). A manual publish can recover a saved revision after deployment failure.
- Use Node 24 and pinned official GitHub actions. Default to read-only contents. Restrict contents write to the trusted refresh job and Pages write and OIDC token permissions to deployment. Use only GitHub's temporary credentials. No stored keys or personal tokens.

## Eight milestones

| Stage | Exit condition |
| --- | --- |
| 1. Understand | Inspect a real Patna response, verify CPCB breakpoints and document users, limitations and sources. |
| 2. Plan | Agree on file boundaries, calculation and failure rules, tests, contributor guidance and acceptance checks. |
| 3. Build | Implement pure calculations, updater and preview server, seed JSON, then build the bilingual static page. |
| 4. Test | Pass offline tests on Node 24 and record manual browser checks below. |
| 5. Review | Recalculate sample results independently, review Hindi and health copy, accessibility, source credits, privacy and workflow permissions. |
| 6. Document | Write setup, methods, attribution, freshness rules, recovery steps and a release checklist. |
| 7. Ship | Deploy the seeded site via manual Pages workflow. Check the public project URL on mobile and desktop and rehearse rollback. |
| 8. Automate | Enable timed refresh, observe a successful scheduled run and verify a simulated failed refresh leaves prior data available. |

## Test plan

Use `node --test` with `node:assert/strict`. Inject the clock, network responses and temporary directory. Ordinary tests never contact the API or overwrite the saved site file.

| Area | Checks |
| --- | --- |
| Index | Both ends of every band for each pollutant, zero, half-unit rounding, PM2.5 at 45 → 75, ties, each pollutant winning, 250/251 and 430/431 transitions, extreme Severe values. Verify the worked example → 309. |
| Windows | 23 vs 24 samples, missing middle row, no future leakage, a spike leaving the window, averaging before rounding, T exactly on and just before an hour, T+48 included and T+49 excluded. |
| Clock and advice | IST half-hour and date changes under different device zones, 12-hour boundary, expired data, future download time, all six advice mappings and matching language keys. |
| Comparisons | Two blocks, ties, flat forecasts, high PM10, all Poor or worse, stale or partial coverage, no qualifying hour. |
| Updater | Valid response, HTTP 429/500, timeout, invalid JSON, mismatched arrays, wrong units or location, null, negative, non-finite, time gaps, duplicates and write failure. Compare original bytes and timestamp after each failure. |
| Browser and release | Test both languages at 320 px and desktop, 200% zoom, keyboard and screen reader, contrast without colour, slow or broken local JSON, retry, tab resume and Pages subpath. Check the network for unexpected requests. Verify deployment and recovery in Actions. |

## Acceptance criteria for release

- [ ] A phone user can identify Patna, the estimate, category, time, two PM values, advice and official-data limitation without opening a help panel.
- [ ] A fresh complete snapshot shows exactly 48 future IST entries. The 24-hour window, higher sub-index, Severe range and lower-hour comparisons pass the cases above.
- [ ] English and Hindi cover every state, including errors and missing suggestions. All six categories have text labels and advice for both audiences. No hour is described as safe.
- [ ] CAMS and Open-Meteo credits, licence, modifications, CPCB source and health guidance are accessible with fresh and saved data.
- [ ] The Pages project URL works without a server process or browser calls to Open-Meteo. No dependencies, secrets, personal data or analytics enter the project.
- [ ] Offline tests pass. Scheduled refresh publishes validated data. A failed update preserves the last good file and deployment, and stale or expired values are clearly dated.
