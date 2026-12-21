# Operating the Patna dashboard

The [public dashboard](https://niteshkumarxyz.github.io/patna-air-quality/)
serves the forecast committed to `main`. **Refreshes are manual.** Publishing
the same revision again preserves its original download time.

Use a recent Node 24 (24.2 or later in the 24.x line) from the repository root.
The commands work in PowerShell and in macOS and Linux terminals.

## Refresh by hand

1. Check the computer's date and time. Keep a copy of any unsaved work and note
   the current `fetchedAt` using the [file check](#check-the-saved-file).
   If you want to try a refresh without changing your checkout, work in a copy.
2. Run one updater at a time. This command makes a real network request and
   replaces [the local forecast](../site/data/patna.json) on success.

   ```sh
   node scripts/refresh.mjs
   ```

3. Expect `Saved 120 hours for Patna at` followed by a UTC timestamp and exit
   status 0. [Check the file](#check-the-saved-file) again, then reload the
   [local preview](../README.md#quick-start) and compare its download time in
   IST (UTC+05:30). A new download can contain the same model values.
   The command neither commits nor publishes the file.

The updater makes [one fixed Patna request](UNDERSTAND.md#one-live-request)
with a 20-second timeout. It validates the previous file if present, checks
the new data in memory, writes a temporary sibling and renames it into place.
A missing file can be seeded on the first successful run.

## Check the saved file

Both checks are offline and read-only. First run the same validator the page
uses, then independently check the AQI calculations.

```sh
node --input-type=module -e "import { readFileSync } from 'node:fs'; import { validateSnapshot } from './site/js/snapshot.js'; const data = validateSnapshot(JSON.parse(readFileSync('site/data/patna.json', 'utf8'))); console.log(data.fetchedAt, data.rows.length, 'hours', new Date(data.rows[0].time * 1000).toISOString(), 'to', new Date(data.rows.at(-1).time * 1000).toISOString());"
node --test test/saved-aqi.test.mjs
```

- The first line of output gives `fetchedAt`, the row count and the first and
  last UTC times. Expect 120 hourly samples from 00:00 on the day before
  retrieval through 23:00 three days after retrieval, by UTC date. The validator
  checks the schema, sources, Patna grid, units, timestamps and particle values.
- The test should pass for all 120 rows. The first 23 lack a full day of history.
  The remaining 97 should match the independent formulas.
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
| `Unexpected forecast metadata` | Check the saved version (1), domain, requested coordinates, GMT, units and source links against [the validator](../site/js/snapshot.js). Restore a compatible, verified file. |
| `Grid point outside Patna` | A returned coordinate is missing, invalid or more than 0.25° from the requested latitude or longitude. Check the city point and model grid before retrying. |
| `Invalid or older download` | The timestamp is invalid or predates the saved download. Check the computer's UTC time and the previous file. Correct the clock or restore a verified copy. Never edit the timestamp to force acceptance. |
| `Incomplete forecast` or `Insufficient coverage` | Expect exactly 120 rows, including at least 23 prior and 48 future hours around retrieval. Check the UTC date and request window. Retry with a complete window. |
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
2. Check the saved file and run `node --test` before pushing to `main`.
   To publish a manual refresh, review and commit `site/data/patna.json`
   first. Each push to `main` starts [Publish dashboard](https://github.com/Niteshkumarxyz/patna-air-quality/actions/workflows/pages.yml).
   To republish, select **Run workflow**, choose `main` and start the run.
   Selecting another branch skips deployment.
3. Check the run's commit and both jobs. The [workflow](../.github/workflows/pages.yml)
   runs `node --test` on Node 24 with `contents: read`. After success, the
   deploy job checks out the same commit, configures Pages, uploads only
   `site/` and deploys to the `github-pages` environment. Only this job gets
   `pages: write` and `id-token: write`. The `pages` concurrency group lets an
   active deployment finish. Neither job downloads new forecast data.
4. Open [the project URL](https://niteshkumarxyz.github.io/patna-air-quality/)
   on mobile and desktop. Verify both languages and check that the stylesheet,
   JavaScript modules and [saved JSON](https://niteshkumarxyz.github.io/patna-air-quality/data/patna.json)
   load under `/patna-air-quality/`. Compare the served `fetchedAt` with the
   deployed commit and check the IST display and any stale warnings. Record
   the working commit and download time for recovery.

### Retry or roll back

If the first run fails at **Configure Pages**, check the source setting above
and run the workflow on `main` again. For other failures, inspect the failing
step and check which version is still public. Correct test or data failures
before pushing. For a temporary deployment error, retry from verified `main`.

If a bad change is live, identify the offending commit and the last working
revision. Rehearse the revert in a disposable checkout with `git revert --no-commit`
followed by the offending commit ID. Inspect `git diff --cached`, run the tests
and saved-file checks, and preview both languages. Apply the reviewed revert
on `main`, commit and push normally. Repeat the public checks above. Preserve
the original data timestamps and never force-push.

## Stage 8 automation plan

Add manual refresh and a six-hour schedule (`17 */6 * * *` at 00:17, 06:17,
12:17 and 18:17 UTC). Scheduled jobs may run late or stop. Monitor the
published `fetchedAt` as well as the last successful run.

1. Test, refresh and validate again. Only the trusted refresh job gets
   `contents: write`. Commit only a changed `site/data/patna.json` as the Actions bot.
2. Stop on failure or a push conflict, report the failing step and leave the
   last deployment in place. Retry from the latest trusted revision after
   resolving the cause. Never force-push.
3. Deploy the validated revision in the same workflow. If the data commit
   succeeded but deployment failed, use the manual deploy for that revision.
   Check that the published download time matches the committed file.

## Release checklist

- [ ] Run `node --test` and both saved-file checks. Investigate failures and
  record skips, including any Windows restriction on creating test junctions.
- [ ] Check the [preview](../README.md#quick-start) in English and Hindi at
  320 px, desktop width and 200% zoom. Test keyboard focus, slider, table,
  screen reader output and labels without colour.
- [ ] Verify 48 future IST hours across midnight on fresh data, PM units,
  category, both advice sections, model time, download age and CPCB disclosure.
- [ ] In a disposable copy, check stale, partial, expired and failed reads,
  Retry and tab resume. Verify warnings, hidden comparisons and retained credits.
- [ ] Check source links, data year, changes, disclaimer and licences. Inspect
  browser requests for same-origin assets only. Review the diff for unrelated
  files, credentials or personal information and update the [changelog](../CHANGELOG.md).
- [ ] **Stage 7 onward** — Check workflow permissions and artifact contents,
  verify the public project path and rehearse rollback.
- [ ] **Stage 8 onward** — Observe a scheduled update and simulate a failed
  refresh. Confirm the previous file, timestamp and deployment survive.
