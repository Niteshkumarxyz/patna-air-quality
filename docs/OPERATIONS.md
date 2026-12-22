# Operating the Patna dashboard

The [public dashboard](https://niteshkumarxyz.github.io/patna-air-quality/)
serves the forecast from the last successful Pages deployment. Each publish
downloads a new forecast in GitHub Actions. The repository keeps a sample
for local use. [Monitor the live download or run a refresh](#monitor-and-rerun).

Use a recent Node 24 (24.2 or later in the 24.x line) from the repository root.
The commands work in PowerShell and in macOS and Linux terminals.

## Station access

The model and offline tests need no credentials. For a live station check,
have a secret manager supply `OPENAQ_API_KEY` in the updater process environment.
Do not put it in commands, files, logs or browser code. In GitHub, use
**Settings → Secrets and variables → Actions** to configure the repository
secret of the same name. Only the deploy job's refresh step receives it.
The key goes only to `api.openaq.org` in the `X-API-Key` header. Redirects
are disabled. Avoid HTTP debugging and environment dumps.

A complete refresh makes 17 sequential OpenAQ v3 requests. It fetches
[hourly data](https://docs.openaq.org/api/operations/sensor_hourly_measurements_get_v3_sensors__sensors_id__hours_get)
for 11 sensors and [latest values](https://docs.openaq.org/resources/latest)
for six locations. The window starts one day before the 15 complete IST days
for rolling averages and includes the partial day. Each hours request fits
on one page of 500. Decoded limits are 512 KiB for hourly aggregates and
16 KiB for latest results. No retries. Space manual runs at least a minute
apart and respect the [OpenAQ rate limits](https://docs.openaq.org/using-the-api/rate-limits).

If the key is missing, expect zero stations. A request failure omits that
station. HTTP 401, 403 or 429 stops further station requests. The updater
reports partial availability without upstream details. The site labels
fallbacks and still publishes both models. It never mixes old station records
into a new download.

For a keyed live check, run a refresh below. Expect six stations if all are
reporting. Check [IDs and coordinates](PLACES.md), latest timestamps and
hourly gaps against OpenAQ Explorer. Verify the PM2.5-only label at Patna
Junction and the Bihta distance warning. If coverage falls, check key
availability, service status, rate limits, changed sensor IDs, units and
periods. Wait before retrying. A station sub-index needs 16 valid hours in
24, independently per pollutant. CAMS requires 24 for both. See the
[method](../README.md#how-the-estimate-works).

## Hourly request budget

Station readings update hourly. Scheduling 24 runs a day gives another
opportunity to refresh an hour after a missed run. With the old six-hour
schedule, the missed 06:17 UTC run on 22 December left the download 11 hours
old. Neither the schedule nor a successful download guarantees new readings.

- [OpenAQ](https://docs.openaq.org/using-the-api/rate-limits) allows 60
  requests per minute and 2,000 per hour. A full run uses 11 + 6 = 17,
  at most 17 in one minute, 17 per scheduled hour and 408 per day.
- [Open-Meteo](https://open-meteo.com/en/terms) allows fewer than 600 calls
  per minute, 5,000 per hour and 10,000 per day. Two grid points mean two
  HTTP requests per run and 48 per day. [Long windows count as multiple
  calls](https://open-meteo.com/en/pricing). For two variables over 16 + 7
  days, budget 23 / 14 rounded up to two calls per request. That gives at
  most four calls in one minute, four per scheduled hour, 96 per day and
  2,976 in 31 days against the 300,000 monthly limit.

These figures assume evenly spaced scheduled runs. Delayed runs, pushes,
manual checks and other users of the same quota add to peak usage.
Page views use only the saved JSON and cost no provider requests.

## Codex health check

Ask Codex to run `$patna-health-check` from the repository root. The
[project skill](../.agents/skills/patna-health-check/SKILL.md) follows the
[Codex skill guide](https://developers.openai.com/codex/skills/). To run the
same checks directly, use Node 24.

```sh
node --test
node scripts/health-check.mjs
```

The first command is offline. The second refreshes a temporary copy of
the saved sample, reads it back and removes the copy. It also fetches the
public Pages JSON independently. Both snapshots must pass schema validation
and the independent AQI check for both grids. A failed check, a future live
timestamp or live data over 12 hours old returns a nonzero status. Review
station counts separately. Fewer than six records can indicate partial
coverage even when the models pass. A station record may have hourly gaps.
Only the updater uses the optional key from [station access](#station-access).

On 22 December 2026, the skill ran on Node 24.13.0. All 83 tests passed
with no skips on rerun outside the sandbox, which had blocked the junction
test. At `12:36:22.634 UTC`, the published file from `11:58:55.551 UTC`
was 37 minutes 27 seconds old and contained **6 of 6 stations**. The
temporary refresh at `12:36:21.951 UTC` was keyless, so it contained
0 of 6 stations. Both checks validated 505 hours each for Patna and Bihta.
The checkout sample and the deployment were unchanged.

## Refresh a local copy

1. Check the computer's date and time. Keep a copy of any unsaved work and note
   the current `fetchedAt` using the [file check](#check-the-saved-file).
   If you want to try a refresh without changing your checkout, work in a copy.
2. Run one updater at a time. This command makes real network requests and
   replaces [the local forecast](../site/data/patna.json) on success.

   ```sh
   node scripts/refresh.mjs
   ```

3. Expect `Saved N hours for Patna at` with the actual count, UTC timestamp and exit
   status 0. [Check the file](#check-the-saved-file) again, then reload the
   [local preview](../README.md#quick-start) and compare its download time in
   IST (UTC+05:30). A new download can contain the same model values.
   The command neither commits nor publishes the file.

The updater requests CAMS Global via [Open-Meteo](https://open-meteo.com/en/docs/air-quality-api)
at central Patna and Bihta with `past_days=16`, `forecast_days=7`, GMT Unix
seconds and both PM series. The API window allows for an incomplete final UTC
day. CAMS Global typically supplies the next 4-5 days. Only trailing pairs
of nulls are trimmed. Each request has a 20-second timeout. Both model
requests must succeed. The updater validates the previous file if present, checks
the new data in memory, writes a temporary sibling and renames it into place.
A missing file can be seeded on the first successful run.

## Check the saved file

Both checks are offline and read-only. First run the same validator the page
uses, then independently check the AQI calculations.

```sh
node scripts/check-snapshot.mjs
node --test test/saved-aqi.test.mjs
```

- The checker prints the UTC retrieval time, counts and limits for central
  Patna and Bihta, then the station count. It validates the saved schema,
  timestamps, units, grid and PM values and independently recomputes each
  model AQI after the first 23 hours. Version 2 includes `bihta` and a
  `stations` array. The original version 1 single-grid sample remains readable
  for migration. A new refresh always writes version 2.
- The second command checks the independent formulas on synthetic data.
- **A valid file can be stale.** Compare `fetchedAt` with the current UTC time
  and the previous download. More than 12 hours old means stale. A future time
  warrants a clock check. Neither check can detect plausible but incorrect
  model values. Inspect the change before accepting it.

## Recover from a failed refresh

`Refresh failed:` and exit status 1 mean the updater did not replace the saved
file. Keep the last good data and its original `fetchedAt`. If the file was
absent, there is still no forecast. Run the file check above first. The same
validation error can come from the previous file or the new response.

| Message or symptom | What happened and what to do |
| --- | --- |
| `fetch failed`, DNS, TLS, connection or redirect error | Check connectivity, DNS, system time and certificate trust. Confirm the fixed HTTPS endpoint. The updater rejects redirects. Keep certificate checks enabled. |
| Timeout or aborted download | The request or body took too long or the connection broke. Check the network and retry later. |
| `Open-Meteo HTTP 429` | Rate limited. Stop retries, check for overlapping jobs and wait for the [service limit](https://open-meteo.com/en/terms) to reset. |
| `Open-Meteo HTTP 5xx` or `206` | The service failed or returned partial content. Wait for recovery and request a complete response. |
| Other `Open-Meteo HTTP` status | Only 200 is accepted. Check the request parameters and [API documentation](https://open-meteo.com/en/docs/air-quality-api), especially for a persistent 4xx. |
| `Forecast response too large` | The decoded body exceeded 64 KiB. Investigate an unexpected payload or changed API format before retrying. |
| `Invalid JSON` | Check the local file for corruption. If it passes, the response could be truncated or an error page. Retry after the service recovers. |
| `Unexpected forecast response` | The API reported an error or a conflicting model domain. Verify `cams_global` and check for a service change. |
| `Unexpected timezone or units` | Expect GMT, zero offset, Unix seconds and both PM series in μg/m³. Compare the query and response with the API specification. |
| `Incomplete series: time`, `pm2_5` or `pm10` | A source array is missing or has the wrong length. Wait for a complete forecast and retry. |
| `Unexpected forecast metadata` | Check the saved version (2), domain, requested coordinates, GMT, units and source links against [the validator](../site/js/snapshot.js). Restore a compatible, verified file. |
| `Grid point outside Patna` | A returned coordinate is missing, invalid or more than 0.25° from the requested latitude or longitude. Check the city point and model grid before retrying. |
| `Invalid or older download` | The timestamp is invalid or predates the saved download. Check the computer's UTC time and the previous file. Correct the clock or restore a verified copy. Never edit the timestamp to force acceptance. |
| `Incomplete forecast` or `Insufficient coverage` | Expect 552 hourly slots per response starting 16 UTC dates before retrieval and at least 48 future hours with values after trimming. Check the UTC date and request window. Retry with a complete window. |
| `Invalid forecast row N` | Inspect zero-based row N for a wrong UTC start, gap, duplicate, null, negative, non-finite or excessively large PM value. Check for a UTC midnight rollover and retry. Never fill gaps with zeros. |
| File read, directory, write, rename or cleanup error | Check permissions, disk space, locks and whether `site/data/` is a directory. Stop other writers. After checking the saved file, remove only a confirmed leftover updater temporary file and retry. |

**If the previous file is corrupt**, preserve it separately for diagnosis.
Restore just `site/data/patna.json` from a known-good revision or backup and
rerun both checks. If none exists, move the corrupt file out of `site/` and
run a fresh download. An invalid existing file blocks replacement. For
persistent API changes, keep the last good file and add a regression test
before changing validation.

**If the file passes but the page fails**, open the HTTP preview and check that
`data/patna.json` loads from the same origin under the site's path. Look for a
404, redirect, HTML error page or a read taking over 12 seconds. Correct the
path or server problem and use Retry. An open tab rejects a file older than
its in-memory copy. After a deliberate rollback, reload the page and verify
the actual download date and any warnings.

## Publish to GitHub Pages

1. In the repository's **Settings → Pages → Build and deployment**, select
   **GitHub Actions** as the source. See [GitHub's Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
2. Run `node --test` before pushing changes to `main`. Each push to `main`,
   manual run on `main` and scheduled run starts [Publish dashboard](https://github.com/Niteshkumarxyz/patna-air-quality/actions/workflows/pages.yml).
   The schedule (`17 * * * *`) targets minute 17 of every UTC hour
   (minute 47 in IST). Keep `main` as the default branch.
   Selecting another branch for a manual run skips deployment.
3. Check both jobs in the [workflow](../.github/workflows/pages.yml). The
   test job runs `node --test` on Node 24. After it passes, the deploy job
   checks out the same commit, sets up Node 24 and runs `node scripts/refresh.mjs`.
   It runs [both saved-file checks](#check-the-saved-file) on the new
   `site/data/patna.json` in that checkout, then uploads only `site/` and
   deploys it to `github-pages`. A failed test, model refresh or saved-file check fails the
   run before upload and leaves the previous site and download time live.
4. Both jobs have `contents: read` and discard checkout credentials. Only
   deploy gets `pages: write` and `id-token: write`. The workflow never
   commits or pushes. The `pages` concurrency group lets an active run finish.
   Publishing the same commit again can produce a different forecast.

### Monitor and rerun

- Open the [published JSON](https://niteshkumarxyz.github.io/patna-air-quality/data/patna.json)
  and compare `fetchedAt` (UTC) with the timestamp logged by
  `node scripts/check-snapshot.mjs` in the latest successful deployment.
  Record the commit and time. Check the download time in IST and any warnings
  on the [dashboard](https://niteshkumarxyz.github.io/patna-air-quality/).
  After code changes, verify both languages on mobile and desktop and check
  that all assets load under `/patna-air-quality/`.
- If the timestamp stops advancing or is over 12 hours old, check for missing
  or failed runs. [GitHub schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
  can be delayed or dropped. GitHub automatically disables scheduled workflows
  in public repositories after **60 days without repository activity**.
- Open **Actions → [Publish dashboard](https://github.com/Niteshkumarxyz/patna-air-quality/actions/workflows/pages.yml)**.
  If disabled, select [Enable workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows#enabling-a-workflow).
  To refresh now, select **Run workflow**, choose `main` and click **Run workflow**.
  Verify the new published `fetchedAt` and check that the next scheduled run occurs.

### Retry or roll back

Inspect the failing step and check which version is still public. For a
download error, use the [refresh troubleshooting table](#recover-from-a-failed-refresh).
For a Pages configuration error, check the source setting above. Correct any
test or data issue before retrying. Once the cause clears, [run the workflow
on the latest `main`](#monitor-and-rerun) or wait for the next scheduled run.

If a bad change is live, identify the offending commit and the last working
revision. Rehearse the revert in a disposable checkout with `git revert --no-commit`
followed by the offending commit ID. Inspect `git diff --cached`, run the tests
and saved-file checks, and preview both languages. Apply the reviewed revert
on `main`, commit and push normally. Repeat the public checks above. Preserve
the original data timestamps and never force-push.

## Release checklist

- [ ] Run `node --test` and both saved-file checks. Investigate failures and
  record skips, including any Windows restriction on creating test junctions.
- [ ] Check the [preview](../README.md#quick-start) in English and Hindi at
  320 px, desktop width and 200% zoom. Test keyboard focus, slider, table,
  screen reader output and labels without colour.
- [ ] Verify the 15 complete IST days, actual forecast end, PM units,
  category, both advice sections, model time, download age and CPCB disclosure.
- [ ] Check nearest stations, negative and missing hours, station-unavailable
  fallback, PM2.5-only labels, latest reading times and attribution. Confirm
  only the refresh step has the OpenAQ secret and no key enters the artifact.
- [ ] In a disposable copy, check stale, partial, expired and failed reads,
  Retry and tab resume. Verify warnings, hidden comparisons and retained credits.
- [ ] Check source links, data year, changes, disclaimer and licences. Inspect
  browser requests for same-origin assets only. Review the diff for unrelated
  files, credentials or personal information and update the [changelog](../CHANGELOG.md).
- [ ] **Stage 7 onward** - Check workflow permissions and artifact contents,
  verify the public project path and rehearse rollback.
- [ ] **Stage 8 onward** - Observe a scheduled update and simulate a failed
  refresh. Confirm the previous file, timestamp and deployment survive.
