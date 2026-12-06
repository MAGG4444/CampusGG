# Manual Test Report — UAT #2

**Test Case ID:** UAT-002
**Test Title:** User Acceptance Testing Round 2 — End-to-End Core Workflows (One-on-One, In-Person)
**Related Requirement(s):** FR-001 (recommendations), FR-003 (verification), FR-005 (messaging), FR-006 (lobbies), FR-008 (forum), FR-014 (lobby membership), NFR-002 (validation)
**Tester / Facilitator:** Tianyu Du
**Date Executed:** 2026-12-02
**Environment:** Live production deployment at https://campusgg.net (React/Vite frontend, NestJS/Node.js backend, PostgreSQL, AWS Redis, WebSockets; desktop browser)
**Format:** Three one-on-one, in-person moderated sessions
**Build Under Test:** `main` production deployment after PR #158 and PR #160

## Preconditions

* The live `campusgg.net` production stack was running with active public lobbies, seeded forum posts, and facilitator accounts available to test lobby invitations, direct messages, and notifications in real time.
* Each participant used a verified `@purdue.edu` email address for registration and sign-in.
* Participants were Purdue students recruited outside the development team.

## Participants

| # | Participant | Campus / gaming background | Why this participant represents the user base | Session date | Format |
| - | ----------- | -------------------------- | --------------------------------------------- | ------------ | ------ |
| 1 | Jiangtian Bai | Purdue University student; competitive Counter-Strike player who regularly teams up with friends online. | Represents CampusGG's core audience of campus gamers who actively look for compatible teammates. | 2026-12-02 | In person, 1-on-1 |
| 2 | Fei Teng | Purdue undergraduate; plays Counter-Strike regularly. | Represents students who already use external gaming communities and want a campus-specific way to find teammates. | 2026-12-02 | In person, 1-on-1 |
| 3 | Erhao | Purdue student; casual gamer. | Represents the broader, less hardcore segment that needs low-friction discovery and joining. | 2026-12-02 | In person, 1-on-1 |

## Test Steps

| Step | Action | Expected Result | Actual Result | Pass/Fail |
| :--: | ------ | --------------- | ------------- | :-------: |
| 1 | Register / sign in with a verified `.edu` account. | User receives a verification OTP, confirms `@purdue.edu` status, and signs in without errors. | All three participants registered and signed in smoothly with their `.edu` accounts. | **Pass** |
| 2 | Set up profile: games, roles, skill level. | User selects played games, preferred roles, and skill level; the profile saves and displays accurately. | Profile creation and updates worked reliably across all three sessions. | **Pass** |
| 3 | Suggested Players: switch game and read recommendation reasons. | Switching games updates recommended teammates and clearly displays match reasons. | Game filtering and recommendation reasons loaded accurately; testers noted unnecessary manual refresh buttons and filler text cluttering the interface (Defect #2). | **Pass (Minor UI Issue)** |
| 4 | Lobby Feed: switch game and open a recommendation. | Switching games filters active lobbies cleanly and opens the selected recommended lobby. | Game switching and opening recommendations worked as expected; unnecessary manual refresh buttons and helper text were again noticed on feed views (Defect #2). | **Pass (Minor UI Issue)** |
| 5 | Create a lobby. | User configures lobby details and creates a live lobby visible in the feed. | Lobby creation succeeded immediately across all sessions. | **Pass** |
| 6 | Join a public lobby and inspect lobby controls. | User joins an active public lobby and sees a clear visual hierarchy for lobby controls, including exiting. | Joining public lobbies worked without error, but testers flagged that the "Leave Lobby" button lacks red or orange warning styling, making a destructive exit action blend in with normal controls (Defect #6). | **Pass (Minor UI Issue)** |
| 7 | Send a lobby invitation and accept it. | User sends an invite to another player; the recipient receives and accepts it to enter the lobby. | Sending and accepting lobby invitations worked reliably in real time. | **Pass** |
| 8 | Send and receive a direct message. | User easily locates friends and chat, sends and receives live DMs, views friend details cleanly, and resets sidebar state smoothly. | Real-time message delivery succeeded, but four UI/UX issues surfaced: the navbar says "Connections" instead of "Friends" alongside a redundant standalone "Messages" section (Defect #1); a duplicate status indicator in the messaging sidebar (Defect #3); reopening the sidebar fails to reset to the main list view (Defect #4); and the friend-details panel layout in the chat interface needs improvement (Defect #5). | **Pass (UI/UX Issues Found)** |
| 9 | Notifications open the right page. | Clicking a notification routes directly to the corresponding lobby, invite, message, or forum thread. | All tested notifications routed participants to the correct destination page. | **Pass** |
| 10 | Forum: view, create, and reply. | User views existing posts, creates a new post, and submits a reply that persists properly. | Viewing, creating, and replying to forum posts functioned properly across all three sessions. | **Pass** |

## Defects & UX Issues

| Issue # | Area | Observed Problem | Severity | Planned Fix |
| :-----: | ---- | ---------------- | :------: | ----------- |
| 1 | Navigation Bar | Uses "Connections" instead of the gaming-familiar "Friends" and includes a redundant standalone "Messages" section alongside the messaging sidebar. | Low | Rename "Connections" to "Friends" and remove the standalone "Messages" section. |
| 2 | General UI / Feeds | Unnecessary manual refresh buttons and accompanying helper text clutter views that already update automatically. | Low | Remove unnecessary refresh buttons and extraneous text. |
| 3 | Messaging Sidebar | Online status indicator is rendered twice in the messaging sidebar. | Low | Remove the duplicate status indicator. |
| 4 | Messaging Sidebar | Closing and reopening the messaging sidebar retains the prior sub-view instead of returning to the main list. | Medium | Reset the sidebar state to the main list view whenever it is reopened. |
| 5 | Chat Interface | The friend details panel inside the chat interface feels awkward and cramped. | Low | Redesign the spacing, alignment, and hierarchy of the friend details panel. |
| 6 | Lobby Controls | The "Leave Lobby" button blends in with non-destructive actions. | Medium | Update the "Leave Lobby" button styling to red or orange. |

## Overall Result

**PASS with minor UI/UX defects — 10/10 core functional tasks passed; 6 UI/UX findings logged.**

Every end-to-end workflow — from `.edu` verification and profile setup to matchmaking recommendations, lobbies, invitations, direct messaging, notifications, and the forum — worked reliably in live one-on-one testing. All six findings are targeted navigation, state-reset, and visual-polish improvements rather than blocking functional failures.

## Evidence & Notes

* **Screenshots/Logs:** No screen recordings or screenshots were captured. The task results table above and the facilitator observations below are the evidence of the sessions.
* **Survey:** No survey was administered. The sessions were moderated one-on-one, and the findings were consolidated immediately after each session.
* **Facilitator observations (not verbatim quotes):**
  * Navigation: testers expected "Friends" rather than "Connections" and questioned the separate Messages page.
  * Clutter: testers noticed unnecessary refresh buttons, helper text, and a duplicate online status indicator.
  * Sidebar: testers expected the messaging sidebar to reopen on its main list.
  * Chat: testers found the friend details panel cramped and awkward.
  * Lobby: testers wanted the "Leave Lobby" action to stand out as destructive.
* **Defects Raised:** Issue [#159](https://github.com/MAGG4444/CampusGG/issues/159) records the CI process defect; the six UX findings above are recorded in this report for the frontend backlog.
* **Additional Notes:** The sessions used the live production deployment at https://campusgg.net, not a local build.

## Personal Contribution (Tianyu Du)

I recruited three Purdue gamers outside the development team and scheduled three one-on-one, in-person sessions on the live deployment. Before each session I prepared verified test accounts and active lobbies so the participant could exercise invitations, direct messages, and notifications in real time rather than only viewing static pages. I facilitated each session without steering the participant's clicks, consolidated the findings immediately after each session, and mapped every issue to the workflow step where it occurred. I then synthesized the findings across all three participants into this report and translated them into six concrete frontend action items for the team.

## UAT #1 vs UAT #2 Reflection

### What we learned in UAT #2 that was different from UAT #1

UAT #1 exposed foundational friction around lobby lifecycle state bugs, overall color and typography choices, and missing onboarding context. UAT #2 showed that the core flows — `.edu` verification, profile setup, Suggested Players, Lobby Feed, lobby creation and joining, live invites, DMs, notifications, and the forum — now work reliably end to end. The feedback shifted from functional correctness to mental-model alignment and interaction polish: participants immediately questioned the "Connections" label, the standalone Messages page, the duplicate status indicator, the sidebar's retained state, the cramped friend-details panel, and the low-visibility "Leave Lobby" button. The one-on-one format made that hesitation visible in a way automated tests cannot. For a future round, we would record sessions with consent and add a short survey so quotes and ratings are captured systematically.

### How the team will address this feedback before the final demo

Before the final demo, the team will address the six findings in three frontend workstreams: (1) navigation and clutter — rename "Connections" to "Friends," remove the standalone Messages section, and remove unnecessary refresh buttons and helper text; (2) messaging and chat — remove the duplicate online indicator, reset the sidebar to the main list on reopen, and redesign the friend-details panel; and (3) action visibility and regression — restyle the "Leave Lobby" button as a red or orange destructive action, deploy the changes to `campusgg.net`, and run a regression walkthrough across the affected tasks. Each change will go through the normal frontend PR and CI process, and the affected flows will be re-tested on the live deployment before demo day.
