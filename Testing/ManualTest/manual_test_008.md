# Manual Test Report

**Test Case ID:** FRS-003  
**Test Title:** Verify Users Can View and Reply to Forum Posts  
**Related Requirement(s):** FR-008  
**Tester Name:** Jingwen Huang  
**Date Executed:** 2026-12-06  
**Environment:** Localhost, Windows 11, Google Chrome  
**Branch:** dev  
**Commit SHA:** c4f763f

## Preconditions

- The frontend and backend are running.
- The user is logged in with a verified account.
- At least one Forum post exists.

## Test Steps

| Step | Action | Expected Result | Actual Result | Pass/Fail |
|---|---|---|---|---|
| 1 | Open the Forum and select a post. | The post content and replies are displayed. | Worked as expected. | PASS |
| 2 | Enter and submit a reply. | The new reply is displayed under the post. | Worked as expected. | PASS |
| 3 | Reply to an existing comment. | The nested reply is displayed under the correct comment. | Worked as expected. | PASS |
| 4 | Expand the nested replies. | The nested replies are displayed. | Worked as expected. | PASS |
| 5 | Collapse the nested replies. | The nested replies are hidden. | Worked as expected. | PASS |
| 6 | Refresh the page and expand the replies again. | All replies remain visible in the correct order and structure. | Worked as expected. | PASS |

## Overall Result

**PASS**

## Evidence & Notes

- **Screenshots/Logs:** [Forum Replies](evidence/FRS-003.png)
- **Defects Raised:** None.
- **Additional Notes:** All tested reply functions worked correctly. The replies remained unchanged after refreshing the page.