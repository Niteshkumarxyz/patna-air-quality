---
name: patna-health-check
description: Check Patna dashboard health when investigating missed refreshes, station coverage or release readiness. Runs offline tests and checks a temporary refresh and live Pages data.
---

From the repository root on Node 24, read [operations](../../../docs/OPERATIONS.md)
and run these checks separately. Report failures and skips even if another
check passes.

1. Run `node --test` offline. Record pass, fail and skip counts.
2. Run `node scripts/health-check.mjs` with network access. It refreshes a
   temporary copy of the saved file, validates both model series and their
   AQI, then independently checks the published Pages JSON. Never refresh
   the checkout, deploy or trigger Actions as part of this check.
3. Report the UTC check time, model hours for each grid, station counts for
   each snapshot, live `fetchedAt` and age. Distinguish a keyless local run
   from a live station outage. Counts measure included station records,
   not guaranteed recent readings. Flag partial coverage, a future timestamp
   or an age over 12 hours. For delays, check the latest successful publish
   per [Monitor and rerun](../../../docs/OPERATIONS.md#monitor-and-rerun).

Use only an existing updater environment variable for optional OpenAQ access.
Never ask for, display, log or save the key. Do not dump the environment,
headers, raw responses or network diagnostics. If access is unavailable,
report the unchecked step and keep the other results.
