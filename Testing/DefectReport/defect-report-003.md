# Defect Report 003

**Defect ID:** DEF-003
**Title:** Frontend unit tests never run in CI
**Severity:** Medium
**Related Requirement:** NFR-002 (verification process)
**Related Test Case:** Frontend unit suite (`campusgg-frontend/tests/*.test.js`)
**Environment:** GitHub Actions, ubuntu-latest, Node.js 20; local Windows 11, Node.js 24
**Status:** Resolved (PR #158 merged into `main`)
**GitHub Issue:** [#159](https://github.com/MAGG4444/CampusGG/issues/159)

## Description

The frontend ships 127 unit tests run by `node --test tests/*.test.js`, but the
`frontend-build-and-test` job in `.github/workflows/ci.yml` executed only
`npm run lint` and `npm run build`. No pull request or push had ever run the
frontend suite in CI, so a change could break tested behavior and still merge
with a green check. The backend job already ran `npm test`; the frontend job
was the only quality gate missing a test step.

## Steps to Reproduce

1. Open `.github/workflows/ci.yml`.
2. Inspect the steps of the `frontend-build-and-test` job.
3. Observe Install, Lint, Build, Upload artifact — there is no test step.
4. Run `npm test` in `campusgg-frontend` locally; 127 tests pass in under 20 s.

## Results

* **Expected Result:** `npm test` runs on every frontend pull request and
  blocks merges when a test fails.
* **Actual Result:** The suite is skipped in CI; only lint and build run.

## Evidence

* Before: CI step list in `.github/workflows/ci.yml` (no test step).
* Fix: PR #158 added a `Run unit tests` step (`npm test`) between lint and build.
* CI job after fix (green):
  https://github.com/MAGG4444/CampusGG/actions/runs/47587537970/job/145886000893
* Local baseline: `npm test` → 127 tests, 0 failures.

## Resolution

* **Suspected Cause:** The frontend job was written before the test suite
  existed and was never updated when `tests/*.test.js` was added.
* **Fix:** Added `Run unit tests` to the frontend CI job in PR #158.
* **Verification After Fix:** The merged PR run shows
  `Build and Test Frontend CampusGG` succeeding with the new step.

## Root Cause Analysis (RCA)

Not required — Medium severity. The process gap is covered by the CI change;
future frontend PRs automatically execute the suite.
