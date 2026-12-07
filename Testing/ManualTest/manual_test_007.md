# Manual Test Report

**Test Case ID:** UI-002  
**Test Title:** Verify Page Navigation and Interaction  
**Related Requirement(s):** FR-002  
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
| 1 | Open the Home page and interact with the available buttons. | The page loads and the buttons work correctly. | Worked as expected. | PASS |
| 2 | Open the Friends page and interact with the player search and friends list. | The page loads and the functions work correctly. | Worked as expected. | PASS |
| 3 | Open the messaging sidebar and select a conversation. | The conversation opens correctly. | Worked as expected. | PASS |
| 4 | Open the Profile page and interact with the profile controls. | The profile information and controls work correctly. | Worked as expected. | PASS |
| 5 | Open the Forum and select a game channel or post. | The selected content is displayed correctly. | Worked as expected. | PASS |
| 6 | Open the Lobby Feed and use the search and filter controls. | The lobby list updates correctly. | Worked as expected. | PASS |
| 7 | Repeat the navigation and interactions across all six views. | All views remain accessible and functional. | No issues were found during repeated testing. | PASS |

## Overall Result

**PASS**

## Evidence & Notes

- **Screenshots/Logs:**
  - [Screenshot 1](evidence/UI-002-1.png)
  - [Screenshot 2](evidence/UI-002-2.png)
- **Defects Raised:** None.
- **Additional Notes:** The Connect and Chat features are now accessed through the Friends page and messaging sidebar. The exact number of interactions per view was not recorded.