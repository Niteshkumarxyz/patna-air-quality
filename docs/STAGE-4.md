# Stage 4 test record

21 December 2026 · Node 24.13.0 · Windows · Local preview

## Offline checks

`node --test` reported 55 passes, including the automatically discovered fixture module.
`node --test "test/*.test.mjs"` ran 54 named cases. There were no failures or skips.

The [independent calculation](../test/saved-aqi.test.mjs) matched all 120 hours in
the saved file downloaded at 2026-12-21T12:12:12.528Z. The first 23 estimates
were unavailable and the other 97 had complete windows. The check reads the file
without updating it. Updater tests used synthetic responses and temporary directories.
Every failure preserved the file bytes, retrieval time and modification time.

## Browser checks

The in-app browser loaded the dashboard from a loopback server under
`/patna-air-quality/`. The server simulated failures and shifted dates in memory.

| Check | Observed result |
| --- | --- |
| English and Hindi at 1280 and 320 px | Both showed the estimate, category, hourly PM, advice, model and download times, CPCB disclosure and credits. No horizontal page overflow with the table expanded. |
| Keyboard | Tab and Shift+Tab moved focus visibly. Enter and Space operated the switches and table. Arrow and End keys moved the hour slider. The 48 rows ran from 21 Dec 18:30 to 23 Dec 17:30 IST. |
| Grayscale | Category names, ranges and current marker remained distinguishable without colour. |
| Slow and broken JSON | A 6.5-second delay allowed a language change while loading. Malformed JSON and a 15-second delay produced bilingual errors. Keyboard retries restored the dashboard. |
| Stale and expired data | Warnings appeared, comparisons stopped and credits remained. Expired data showed a dated last estimate and no hourly forecast. |
| Simulated visibility change | A failed reread retained the saved estimate and credits with a warning. The next successful read cleared it. During an initial pending read, the loading notice disappeared before the fix. It stayed visible after the fix until data arrived. |

## Limits

- A 640 px viewport passed the reflow check in both languages. Native 200% zoom
  and screen reader output remain unverified.
- Switching in-app tabs did not trigger a reread. The visibility check dispatched
  the browser event in a temporary preview. A real background-to-foreground
  transition remains unverified.
- The local server logged only the expected project files during normal loading.
  No browser-wide network capture was available to rule out third-party requests.
- Live Pages deployment and Actions recovery belong to later stages.
