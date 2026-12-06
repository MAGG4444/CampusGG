# User Acceptance Test (UAT) Report #2

> **Status: IN PROGRESS — awaiting real participant sessions.**
> This file is a structured scaffold, not a completed report. Do not submit it
> until every bracketed field is replaced with data from actual sessions. No
> participant names, quotes, ratings, or findings may be invented.

**Test Case ID:** UAT-002
**Related Requirement(s):** FR-001 (recommendations), FR-003 (verification), FR-005 (messaging), FR-006 (lobbies), FR-014 (lobby membership)
**Test Owner:** Tianyu Du
**Build Under Test:** `main` after PR #158 / PR #160 (record the exact commit SHA at session time)
**Environment:** `https://campusgg.net` (or local build), browser and OS recorded per session
**Session Window:** [start date] – [end date]

## Purpose

Evaluate whether verified campus users can complete the core CampusGG flows
without moderator help: discover compatible players and lobbies, send and
accept a lobby invitation, and verify that recommendations respect the game
and role they selected. UAT #2 focuses on the multi-game recommendation and
lobby-invitation work added after Check 1.

## Participants

Record only people who actually took part and consented to their feedback
being used in this report.

| # | Participant (name or agreed initials) | Campus / Role | Session date | Consent to quote | Notes |
| - | ------------------------------------- | ------------- | ------------ | ---------------- | ----- |
| 1 | [real participant] | [e.g., Purdue, CS2 player] | [YYYY-MM-DD] | [Yes/No] | [moderated in person / remote] |
| 2 | [real participant] |  |  |  |  |
| 3 | [real participant] |  |  |  |  |

**Recruitment source:** [e.g., Team 6 deployment reviewers — Luna Brown, Harry
Deng, Ethan Ottinger — or campus gaming Discord]. Record how each person was
invited and whether they had used CampusGG before.

## Session Protocol

Each session is moderated, think-aloud, and lasts 15–20 minutes. The moderator
does not help unless the participant is blocked for more than two minutes.

1. Sign in with a verified .edu account and open the profile.
2. Add or confirm at least two game profiles with preferred roles.
3. Open Connect → Suggested Players; switch the active game; explain what
   changed and whether the suggestions make sense.
4. Open the Lobby Feed; switch games; open a recommended lobby.
5. Send a lobby invitation to a friend and accept it from the other account.
6. Send a direct message and confirm it arrives.
7. Complete the post-session survey (below).

## Post-Session Survey

Five-point scale (1 = strongly disagree, 5 = strongly agree), plus free text.

| # | Statement | P1 | P2 | P3 | Mean |
| - | --------- | -- | -- | -- | ---- |
| 1 | The suggested players matched the game I selected. |  |  |  |  |
| 2 | The reasons shown for a recommendation were understandable. |  |  |  |  |
| 3 | I could tell which game the lobby list was showing. |  |  |  |  |
| 4 | Sending and accepting a lobby invitation was easy. |  |  |  |  |
| 5 | I would use CampusGG to find teammates again. |  |  |  |  |

Survey form: [paste the form URL actually used for UAT #2]

## Findings

| ID | Finding | Severity (Critical/High/Medium/Low) | Evidence | Follow-up |
| -- | ------- | ----------------------------------- | -------- | --------- |
| F-01 | [observation supported by a task result or quote] |  | [task number / timestamp] | [issue link or "none"] |

**Task success summary:** [x of y participants completed each task without help]

## Verbatim Quotes

Only include quotes from participants who consented. Keep them verbatim; do not
paraphrase inside quotation marks.

* "[quote]" — Participant [n], [context]
* "[quote]" — Participant [n], [context]

## Personal Contribution (Tianyu Du)

Describe concretely what you did, not what the team did:

* Wrote the UAT #2 session script and survey questions.
* Recruited and scheduled the participants listed above.
* Moderated [n] of [n] sessions and took notes.
* Triaged findings into the table above and filed follow-up issues.
* Compared UAT #1 and UAT #2 results and wrote the reflection below.

## UAT #1 vs UAT #2 Reflection

**UAT #1 baseline (2026-10-30):** three participants — Rishab Bhatia, Melinda
Thomas, and Hasan Siddiqui — tested the Check 1 build. Survey:
https://docs.google.com/forms/d/1NE99JEm12TY5LfQsyPKCsRz05VYVqwhd5rNVu0SHabM/edit

Answer these after the UAT #2 sessions:

1. Which UAT #1 usability problems disappeared in UAT #2, and what changed in
   the product to fix them?
2. Which UAT #1 problems persist? [list with evidence]
3. What did UAT #2 reveal that UAT #1 could not, because the recommendation
   and lobby-invitation features did not exist yet?
4. Did participants behave differently this time (e.g., switched games without
   prompting, understood role reasons, completed invitations unaided)?
5. What would you change about the UAT protocol itself for a future round
   (tasks, timing, participant mix)?

## Evidence & Notes

* **Screenshots/Recordings:** [repo paths or links; obtain consent before
  publishing faces or names]
* **Survey export:** [path to the raw export, not hand-entered numbers]
* **Defects Raised:** [GitHub issue links]
* **Limitations:** [sample size, prior CampusGG experience, device mix]
