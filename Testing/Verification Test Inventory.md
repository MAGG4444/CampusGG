# CampusGG Verification Test Inventory

**Purpose:** This document contains the verification tests used to evaluate the CampusGG implementation against the software requirements defined in the Final Software Design Project (SDP). Tests from the team's Requirements Verification Traceability Matrix (RVTM) are included and additional tests have been added where necessary to provide coverage for the current software requirements. Tests are categorized as Unit, Integration, or System tests. Tests that have not yet been executed are identified as planned or not yet implemented rather than being reported as passed.

**RVTM Reference:** https://docs.google.com/spreadsheets/d/1aw4wVFeKvnpvVjaV_OZzfsBNCL_1easfMTCObMuUoWs/edit?gid=0#gid=0

**Test Evidence:** Evidence links will be added as tests are executed. Evidence may consist of GitHub Actions logs, API test results, screenshots, manual test reports, or other appropriate artifacts. For tests that are not yet integrated into CI, the inventory will identify the expected integration date according to the implementation schedule.

**Test Cases :** https://docs.google.com/spreadsheets/d/1pH3WnTj1MWhbt5b3LaN2uu08pwGcJVZ-5pTxC6lExCA/edit?gid=1360730442#gid=1360730442

---

## Filtered Inventory — Ver/Val Check 2 (Tianyu Du)

This is a filtered Markdown view of the team inventory above, limited to the
test cases owned by Tianyu Du plus the automated tests added for Check 2. The
Google Sheet remains the team-wide source of truth; rows below were copied on
2026-12-05 and their status/evidence were updated from the Check 2 runs.

**Build under test:** `main` at the merge of PR #158 (`2a95dc8`), plus PR #160.

| Test ID | Level | Description | Req ID | Owner | Tool | Automated | In CI | Evidence | Status |
| ------- | ----- | ----------- | ------ | ----- | ---- | --------- | ----- | -------- | ------ |
| UEV-001 | Integration | Verify registration with a valid .edu address generates a unique verification code. | FR-003 | Tianyu | Jest + Supertest | Yes | Yes | `test/auth.e2e-spec.ts`; [PR #160 integration job](https://github.com/MAGG4444/CampusGG/pull/160/checks) | Completed |
| UEV-002 | Integration | Verify verification works across five university .edu domains. | FR-003 | Tianyu | Jest + Supertest | Yes | Yes | `test/auth.e2e-spec.ts` ("accepts .edu addresses from five different campuses"); [PR #160 integration job](https://github.com/MAGG4444/CampusGG/pull/160/checks) | Completed |
| UEV-003 | Unit | Verify verification codes expire. **Note:** the implementation and tests use a 10-minute TTL; the sheet's "24 hours" wording is stale and should be corrected. | FR-003 | Tianyu | Jest | Yes | Yes | `src/auth/auth.service.spec.ts`; [PR #158 backend unit job](https://github.com/MAGG4444/CampusGG/actions/runs/47587537970/job/145886000756) | Completed |
| UEV-004 | Integration | Verify an invalid, reused, or expired verification code cannot verify an account. | FR-003 | Tianyu | Jest + Supertest | Yes | Yes | `test/auth.e2e-spec.ts`; [PR #160 integration job](https://github.com/MAGG4444/CampusGG/pull/160/checks) | Completed |
| IV-001 | Unit | Verify invalid required input values are rejected with appropriate validation behavior. | NFR-002 | Tianyu | Jest | Yes | Yes | DTO/service validation specs; [PR #158 backend unit job](https://github.com/MAGG4444/CampusGG/actions/runs/47587537970/job/145886000756) | Completed |
| IV-002 | Integration | Verify malformed request data does not bypass server-side validation. | NFR-002 | Tianyu | Jest + Supertest | Yes | Yes | `test/auth.e2e-spec.ts` malformed-payload test; `test/recommendations.e2e-spec.ts` `limit=0` test; [PR #160 integration job](https://github.com/MAGG4444/CampusGG/pull/160/checks) | Completed |

### Automated coverage added since Check 1

| Area | Tests | Evidence |
| ---- | ----- | -------- |
| Steam account linking, OpenID callback validation, stats/cache behavior | 40 unit tests (controller 6, service 18, OpenID 10, API 6) | [PR #158 backend unit job](https://github.com/MAGG4444/CampusGG/actions/runs/47587537970/job/145886000756) |
| Recommendation scoring (lobby and suggested users) | 43 unit tests (service 12, lobby scorer 20, user scorer 11) | [PR #158 backend unit job](https://github.com/MAGG4444/CampusGG/actions/runs/47587537970/job/145886000756) |
| Recommendations HTTP integration (guard → controller → service → scoring) | 6 integration tests | `test/recommendations.e2e-spec.ts`; [PR #160 integration job](https://github.com/MAGG4444/CampusGG/pull/160/checks) |
| Five-campus .edu registration | 1 integration test | `test/auth.e2e-spec.ts`; [PR #160 integration job](https://github.com/MAGG4444/CampusGG/pull/160/checks) |
| Frontend unit suite, now enforced in CI | 127 tests | [PR #158 frontend job](https://github.com/MAGG4444/CampusGG/actions/runs/47587537970/job/145886000893) |

Backend totals: **40 suites / 263 tests** (Check 1 baseline was 11 suites /
54 tests). Integration totals: **3 suites / 21 tests** (Check 1 baseline was
2 suites / 14 tests).

## Incomplete Tests and Plans

All test cases owned by Tianyu Du for Check 2 are complete and run in CI.
Team-wide System tests that remain `Planned` in the Google Sheet (for example
UI-002, RC-001–RC-004, IN-001–IN-006, FRS-003–FRS-005, MOB-001, REP-001,
SEC-001–SEC-004, PROF-001, LFG-001–LFG-003, LOB-002–LOB-003, PRV-001,
A11Y-001–A11Y-002, PERF-001–PERF-002, PWD-002–PWD-005, IV-003) are owned by
other team members and stay tracked in the sheet. The two known documentation
corrections are:

| Item | Current state | Planned correction | Owner | ETA |
| ---- | ------------- | ------------------ | ----- | --- |
| UEV-001 description | Sheet says "verification link"; implementation sends a 6-digit OTP code | Update sheet wording to "verification code" | Tianyu | Next sheet edit |
| UEV-003 description | Sheet says "24 hours"; code uses a 10-minute OTP TTL | Update sheet wording to 10 minutes | Tianyu | Next sheet edit |
| UEV-001/UEV-004 evidence links | Point at older workflow runs | Replace with the PR #160 integration job link | Tianyu | Next sheet edit |
