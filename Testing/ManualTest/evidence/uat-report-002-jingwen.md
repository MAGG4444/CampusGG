# User Acceptance Test Report

**UAT Round:** 2  
**Date:** December 6, 2026  
**Participant:** Yejia Zhang  
**Environment:** Production, Desktop and Mobile (390 × 844)  
**Website:** https://campusgg.net  
**Version:** v0.1.0

## Participant Background

Yejia plays CS2 and Valorant. He represents our target users because CampusGG is designed to help student gamers find teammates.

## Test Objective

Verify that users can navigate CampusGG and use its main features before and after signing in on desktop and mobile screens.

## Test Activities and Results

| Step | Action | Expected Result | Actual Result | Pass/Fail |
|---|---|---|---|---|
| 1 | Fill out the Create Lobby form as a guest and sign in. | The user is asked to sign in before editing, or the entered information is retained after signing in. | The login requirement appeared after completing the form. The entered information was lost after signing in. | FAIL |
| 2 | Search for lobbies on a mobile screen. | The search bar remains readable and usable. | The search worked, but the input field was only 4 pixels wide. | FAIL |
| 3 | Click Find a Squad. | The button clearly indicates whether it searches for or joins a lobby. | The user joined a lobby without a preview or confirmation. | FAIL |
| 4 | Apply a lobby filter and navigate to the Sign In page. | The selected filter remains available when returning to the Lobby Feed. | The selected filter was lost. | FAIL |
| 5 | Compare the timestamp of a post on the Forum feed and detail page. | Both pages show the same time. | The displayed times differed by six hours. | FAIL |
| 6 | Open Find Friends as a guest. | The page clearly explains that login is required. | The message indicated that player search was not available. | FAIL |
| 7 | Create a Forum draft as a guest. | The login requirement is displayed before editing. | The requirement appeared only when saving the draft. | FAIL |
| 8 | Save and restore a Lobby draft after signing in. | The saved lobby information is restored. | Worked as expected. | PASS |
| 9 | Save and restore a Forum draft after signing in. | The saved post information is restored. | Worked as expected. | PASS |
| 10 | Search and filter lobbies. | The lobby list updates based on the selected filters. | Worked as expected. | PASS |
| 11 | Open a Forum post and return to the Forum. | The user returns to the original game channel. | Worked as expected. | PASS |

## Participant Feedback

- Display login requirements before users start filling out forms.
- Keep the entered information after signing in.
- Improve the mobile search bar layout.
- Make the Find a Squad button clearer.
- Retain selected filters during navigation.
- Display consistent Forum timestamps.
- Provide clearer messages for guests.

## Overall Result

4 tests passed and 7 tests failed.

## Evidence & Notes

- **Participant Feedback:** [CampusGG-Feedback.md](evidence/CampusGG-Feedback.md)
- **Related GitHub Issue:** https://github.com/MAGG4444/CampusGG/issues/169
- **Additional Notes:** The participant did not publish lobbies or posts, send messages, or change profile information. Test drafts were deleted, and the participant left the joined lobby after testing.

## Next Steps

Improve the login process, mobile layout, button descriptions, and navigation. Retest the affected features before the final demo.