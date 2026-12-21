# Working on the Patna Air Quality Dashboard

Read [PLAN.md](PLAN.md) and [docs/UNDERSTAND.md](docs/UNDERSTAND.md) before changing behaviour. Follow the stage requested by the user. Stages 1 and 2 are documentation only.

## Commands

Run from the repository root in PowerShell. Node 24 and Git are the only local tools required.

| Command | Purpose |
| --- | --- |
| `git status --short --branch` | Check the branch and existing work first. |
| `node --version` | Confirm Node 24. |
| `git diff --check` and `git diff --cached --check` | Check unstaged and staged changes for whitespace problems. |
| `git diff --cached` | Inspect exactly what will be committed. |

The following commands are planned for later stages. No scripts, app or test suite exist in the initial documentation commit.

| Command | Once implemented |
| --- | --- |
| `node --test` | Run the full offline suite. |
| `node --test test/aqi.test.mjs` | Run the targeted AQI tests. |
| `node scripts/serve.mjs` | Preview the static site on localhost. |
| `node scripts/refresh.mjs` | Make a real request and update the saved JSON on success. Use only for an intentional refresh. |

## Implementation rules

- Ask the user before installing anything. Use plain HTML, CSS and JavaScript, browser APIs and Node 24 built-ins only. No npm packages, frameworks, bundlers, remote libraries, web fonts or CDN dependencies.
- Use UTF-8, two spaces, descriptive names, ES modules and explicit `node:` imports for built-ins. Prefer `const`, single quotes and consistent semicolons in JavaScript. Keep calculation and validation functions independent of the DOM, network, file system and system clock.
- Use semantic HTML, relative project paths, responsive CSS and visible keyboard focus. Render external values as text. Keep English and Hindi strings together and update both, including labels, errors, advice and accessibility text. Communicate categories in words as well as colour.
- Keep runtime assets under `site/`. Serve the saved JSON from the same origin. Only the updater contacts Open-Meteo. Validate before atomic replacement and preserve the last good file and retrieval time on any failure.

## Data integrity and privacy

- Use only Patna's fixed city coordinates and the keyless, non-commercial CAMS Global feed via Open-Meteo. Show linked CAMS and Open-Meteo attribution, licence, data year, modifications and disclaimer with the results. Preserve credits in saved-data states. See [source details](docs/UNDERSTAND.md#use-and-attribution).
- Label every result as a model-based PM-only estimate. Make the distinction from official CPCB station readings clear in both languages. Follow the documented 24-hour means, breakpoints, rounding and Severe range. Cite primary sources and add regression tests for any method change.
- Use Unix seconds for calculations and IST for display. Never convert missing values to zero, hide stale data warnings, promise a safe hour or give personalised medical advice.
- **Never commit secrets, keys, tokens, credentials, personal data, local configuration or identifying logs.** Do not collect visitor locations or add tracking. Keep fixtures synthetic. Use least-privilege GitHub Actions permissions and temporary platform credentials only. Never print credentials.

## Verification and Git

- Add or update `node:test` cases for behaviour changes. Use `node:assert/strict`, fixed times, fake responses and temporary files. Include invalid input and recovery paths. Keep tests offline and separate from the production snapshot.
- Run the relevant tests and the full suite before submitting code. Check both languages, mobile layout, keyboard navigation, IST dates, attribution and failure states for UI changes. For documentation-only changes, verify links, examples and diffs. Report what was checked and what remains unverified.
- Preserve unrelated work. Stage intended paths explicitly and inspect the staged diff. Use the existing Git identity without co-author trailers. Never force-push, publish or deploy without authorization.
