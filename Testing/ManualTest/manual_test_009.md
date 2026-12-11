# Manual Test Report

**Test Case ID:** MOB-001  
**Test Title:** Verify Mobile Usability  
**Related Requirement(s):** FR-009  
**Tester Name:** Jingwen Huang  
**Date Executed:** 2026-12-06  
**Environment:** Localhost, Windows 11, Google Chrome DevTools  
**Branch:** dev  
**Commit SHA:** c4f763f

## Preconditions

- The frontend and backend are running.
- The user is logged in with a verified account.
- Mobile device mode is enabled in Chrome DevTools.

## Test Steps

| Step | Action | Expected Result | Actual Result | Pass/Fail |
|---|---|---|---|---|
| 1 | Open CampusGG in mobile device mode. | The website adjusts to the mobile screen size. | The website loaded in mobile device mode. | PASS |
| 2 | Open the Lobby Feed and check the search bar and buttons. | The search bar and buttons remain readable and usable. | The search bar became too narrow between the Filter and Create Lobby buttons. | FAIL |
| 3 | Open the Forum and check the search bar and buttons. | The search bar and buttons remain readable and usable. | The search bar became too narrow during mobile testing. | FAIL |

## Overall Result

**FAIL**

## Evidence & Notes

- **Screenshots/Logs:**
  - [Lobby Feed](evidence/MOB-001-1-lobby.png)
  - [Forum](evidence/MOB-001-2-forum.png)
- **Defects Raised:** Mobile search bar layout issue.
- **Additional Notes:** The layout needs improvement for different screen sizes and mobile devices. The Forum screenshot shows the mobile layout but does not capture the narrow search bar issue.