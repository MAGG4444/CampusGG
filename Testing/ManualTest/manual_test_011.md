# Manual Test Report

**Test Case ID:** REP-001  
**Test Title:** Verify User Reputation System  
**Related Requirement(s):** FR-010  
**Tester Name:** Jingwen Huang  
**Date Executed:** 2026-12-06  
**Environment:** Localhost, Windows 11, Google Chrome  
**Branch:** dev  
**Commit SHA:** c4f763f

## Preconditions

- The frontend and backend are running.
- Two verified user accounts are available.
- Both users have participated in the same lobby.

## Test Steps

| Step | Action | Expected Result | Actual Result | Pass/Fail |
|---|---|---|---|---|
| 1 | Sign in with the first account. | The user signs in successfully. | Worked as expected. | PASS |
| 2 | Open the Friends list and select the second user. | The selected user's profile is displayed. | Worked as expected. | PASS |
| 3 | Click the Like button. | The like is submitted and the reputation count increases. | Worked as expected. | PASS |
| 4 | Refresh the page and reopen the user profile. | The updated reputation count is retained. | Worked as expected. | PASS |
| 5 | Sign out and sign in with the second account. | The updated reputation count is displayed on the user's profile. | Worked as expected. | PASS |

## Overall Result

**PASS**

## Evidence & Notes

- **Screenshots/Logs:** [REP-001-1-test1liked.png](evidence/REP-001-1-test1liked.png), [REP-001-1-test2cansee the like.png](evidence/REP-001-1-test2cansee%20the%20like.png)
- **Defects Raised:** None.
- **Additional Notes:** The reputation feature allows users to submit likes to other users. The reputation count remains saved after refreshing the page.