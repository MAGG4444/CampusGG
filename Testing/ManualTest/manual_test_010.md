# Manual Test Report

**Test Case ID:** PROF-001  
**Test Title:** Verify Profile Creation and Editing  
**Related Requirement(s):** FR-012  
**Tester Name:** Jingwen Huang  
**Date Executed:** 2026-12-06  
**Environment:** Localhost, Windows 11, Google Chrome  
**Branch:** dev  
**Commit SHA:** c4f763f

## Preconditions

- The frontend and backend are running.
- The user is logged in with a verified account.

## Test Steps

| Step | Action | Expected Result | Actual Result | Pass/Fail |
|---|---|---|---|---|
| 1 | Open the Profile page and select Edit Profile. | The profile editing form is displayed. | Worked as expected. | PASS |
| 2 | Add or change favorite games. | The selected games can be updated. | Worked as expected. | PASS |
| 3 | Update the skill level and preferred roles. | The skill level and roles can be updated. | Worked as expected. | PASS |
| 4 | Update the availability. | The user can set and update availability. | No availability field is available. | FAIL |
| 5 | Update the Bio. | The Bio can be edited. | Worked as expected. | PASS |
| 6 | Save the profile changes. | The updated information is displayed. | Worked as expected. | PASS |
| 7 | Sign out and sign in again. | The saved profile information remains unchanged. | All saved information remained unchanged. | PASS |

## Overall Result

**FAIL**

## Evidence & Notes

- **Screenshots/Logs:** [FR-012-1-beforeedit.png](evidence/FR-012-1-beforeedit.png), [FR-012-2-afteredit.png](evidence/FR-012-2-afteredit.png)
- **Defects Raised:** Missing availability field in Edit Profile.
- **Additional Notes:** Profile editing and saving work correctly for the available fields. Availability is not supported.