# Demo seed runbook

`campusgg-backend/scripts/demo-seed.cjs` prepares the presentation data set for
CampusGG. It seeds shared public content by default and adds viewer-specific
social fixtures only when `DEMO_VIEWER_EMAIL` is set.

Use `you@purdue.edu` as the placeholder in examples. The real viewer email is
read from `DEMO_VIEWER_EMAIL` at runtime and is never stored in the scripts or
this document.

## Prerequisites

- PostgreSQL is running and `campusgg-backend/.env` has a valid
  `DATABASE_URL`.
- Backend dependencies are installed (`npm install` in `campusgg-backend`).
- The viewer account already exists and is edu-verified. The seed never creates
  the viewer account.
- The viewer path needs the `connections` and `direct_messages` tables. On the
  development database, start the backend once so TypeORM `synchronize` creates
  them, then stop it:

  ```powershell
  cd campusgg-backend
  npm run start:dev
  ```

  On a fresh database, apply the migrations instead:

  ```powershell
  npm run migration:run
  ```

## Commands

### Shared public seed

```powershell
cd campusgg-backend
npm run seed:demo
```

This seeds demo users, 18 public lobbies with chat, forum posts/comments,
likes/follows, and the canonical forum channels. It inserts missing rows and
skips existing ones.

### Viewer-specific fixtures

PowerShell:

```powershell
$env:DEMO_VIEWER_EMAIL = "you@purdue.edu"
npm run seed:demo
```

Bash:

```bash
DEMO_VIEWER_EMAIL=you@purdue.edu npm run seed:demo
```

This adds the viewer's posts, comments, likes, follows, 5 friends, 3 incoming
friend requests, 2 outgoing friend requests, 5 DM threads, and 1 lobby
invitation.

Optional campus override:

```powershell
$env:DEMO_CAMPUS_DOMAIN = "purdue.edu"
```

Campus domain precedence is `DEMO_CAMPUS_DOMAIN`, then the domain of
`DEMO_VIEWER_EMAIL`, then `purdue.edu`. Demo users are normalized to
`demo.<key>@<campus-domain>` only when they are seed-owned `demo_*` accounts
with `demo.*` emails. Real accounts are never modified.

### Reset

`--reset` is the only destructive path. It previews the cascade and makes no
changes unless `DEMO_SEED_CONFIRM=yes` is also set.

Preview only:

```powershell
npm run seed:demo -- --reset
```

Apply the reset and seed again:

```powershell
$env:DEMO_SEED_CONFIRM = "yes"
npm run seed:demo -- --reset
```

The reset removes demo-owned lobbies, memberships, chat, forum content, demo
connections and DMs, and seeded viewer content. It preserves demo user accounts
(and their IDs), real accounts, and the viewer's gaming profiles. Use it once to
retire a legacy demo lobby set, then default runs stay additive.

## What gets seeded

| Content | Default run | Viewer run |
| --- | ---: | ---: |
| Demo users | 45 | 45 |
| Public lobbies | 18 | 18 |
| Lobby chat messages | 43 | 43 |
| Public forum posts | 24 | 24 |
| Public forum comments | 60 | 60 |
| Viewer posts | 0 | 2 |
| Viewer comments | 0 | 3 |
| Comments on viewer posts | 0 | 4 |
| Friends | 0 | 5 |
| Incoming friend requests | 0 | 3 |
| Outgoing friend requests | 0 | 2 |
| DM threads | 0 | 5 |
| Lobby invitations | 0 | 1 |

Lobby distribution:

| Game | Lobbies |
| --- | ---: |
| CS2 | 4 |
| Valorant | 4 |
| League of Legends | 3 |
| Dota 2 | 2 |
| Overwatch 2 | 2 |
| Rocket League | 2 |
| It Takes Two | 1 |

Every seeded lobby is public and open. The required presentation states are:

- `Rocket League Doubles`: 1/2
- `Rocket League 3v3`: 2/3
- `It Takes Two Co-op`: 1/2

Overwatch 2 uses standard five-player limits: `Flex Queue Chill` is 2/5 and
`OW2 Ranked Push` is 3/5.

## Score matrix

The matrix assumes the viewer has the demo profiles the seed adds when a game
is missing: CS2 Support/Entry Intermediate, Valorant Controller Intermediate,
League Mid/Top/Jungle Intermediate, Dota 2 Hard Support/Soft Support/Offlane
Advanced, Overwatch 2 Support Intermediate, Rocket League Intermediate, and It
Takes Two Beginner. Existing viewer roles are left untouched, so a different
profile produces different scores.

| Game | Lobby | Occupancy | Score | Fit |
| --- | --- | ---: | ---: | --- |
| CS2 | Late Night CS2 Queue | 4/5 | 0.980 | great |
| CS2 | First Win of the Day | 3/5 | 0.690 | good |
| CS2 | Purdue CS2 Scrims | 2/5 | 0.533 | possible |
| CS2 | Premier Five Stack | 2/5 | 0.513 | possible |
| Valorant | Ranked Five Grind | 3/5 | 0.960 | great |
| Valorant | Sentinel Site Lock | 3/5 | 0.692 | good |
| Valorant | Unrated Chill Queue | 2/5 | 0.517 | possible |
| Valorant | Aim Lab Warmup | 2/5 | 0.513 | possible |
| League of Legends | League Flex Five | 3/5 | 0.960 | great |
| League of Legends | Clash Practice Block | 2/5 | 0.732 | good |
| League of Legends | Mid Lane Academy | 2/5 | 0.513 | possible |
| Dota 2 | Dota Draft Lab | 3/5 | 0.959 | great |
| Dota 2 | Carry Farm Off | 2/5 | 0.587 | good |
| Overwatch 2 | Flex Queue Chill | 2/5 | 0.789 | great |
| Overwatch 2 | OW2 Ranked Push | 3/5 | 0.533 | possible |
| Rocket League | Rocket League Doubles | 1/2 | 0.799 | great |
| Rocket League | Rocket League 3v3 | 2/3 | 0.654 | good |
| It Takes Two | It Takes Two Co-op | 1/2 | 0.798 | great |

Recommendations show at most three lobbies per game. The fourth CS2 and
Valorant options remain available in Browse.

## Recommendation receipt

`npm run receipt` prints the full score breakdown behind the cards — every
candidate lobby, its five sub-scores, the weighted total, the fit label, which
card slot it landed in, and the reason shown to the viewer. It is read-only.

```powershell
cd campusgg-backend
npm run receipt -- --viewer=you@purdue.edu --game=CS2
npm run receipt -- --viewer=you@purdue.edu --game=CS2 --json
```

`--now=<ISO timestamp>` pins the scoring clock so a captured receipt stays
reproducible; without it the freshness term decays against the real clock.
`--limit=<n>` widens the returned set.

Generate the receipt immediately after the final seed. Freshness has a
48-hour half-life, so the scores above are only accurate while the seeded
lobbies are new.

## Idempotency and invite refresh

- Default runs use deterministic IDs and `ON CONFLICT DO NOTHING`. Re-running
  does not duplicate users, lobbies, chat, posts, comments, likes, follows,
  connections, or DMs.
- Existing demo lobbies are reused by host plus lobby name. The seed does not
  delete or recreate them on default runs.
- Seeded memberships are backdated to their lobby's `created_at`. This keeps
  membership timestamps consistent with lobby age.
- On a viewer re-run, the deterministic invitation is refreshed only when it is
  still unaccepted: `created_at` is moved back to 15 minutes ago and `read_at`
  is cleared. The refresh is clamped against the inviter's `joined_at` so the
  invitation is never older than the inviter's membership. Accepted invitations
  are left untouched.
- A seed advisory lock serializes concurrent seed runs.

## Presentation click path

1. Log in as the verified viewer account.
2. Open recommendations. The top cards should include Late Night CS2 Queue
   (0.980), Ranked Five Grind (0.960), League Flex Five (0.960), Dota Draft Lab
   (0.959), Flex Queue Chill (0.789), Rocket League Doubles (0.799), and It Takes
   Two Co-op (0.798).
3. Browse all lobbies and show the 18 public lobbies and open states.
4. Open Late Night CS2 Queue to show 4/5 occupancy and the seeded chat.
5. Open the forum to show 24 public posts, 60 comments, and the viewer's posts
   and comments.
6. Open friends to show 5 accepted friends, 3 incoming requests, and 2 outgoing
   requests.
7. Open messages to show the 5 DM threads and the unread invitation from Nova.
8. Join a lobby to demonstrate the join flow. The viewer is not added to a lobby
   by the seed, so leave any existing lobby first if the account is already in
   one.

## Troubleshooting

- `Viewer fixtures need the connections and direct_messages table(s)`: start the
  backend once so `synchronize` creates them, or apply the migrations.
- `DEMO_VIEWER_EMAIL ... does not match an existing account`: create and verify
  the account first. The seed will not create it.
- `DEMO_VIEWER_EMAIL ... is not edu-verified`: verify the account before running
  viewer fixtures.
- `A demo user is already in another lobby`: the database still has a legacy
  demo lobby set. Run the reset preview, inspect the counts, then apply the
  reset once.
- `Demo-owned lobbies in database` is greater than 18: legacy demo lobbies are
  still present. Preview and apply the reset once for the exact demo set.
- The invitation is missing or old: run the viewer seed again. Only an
  unaccepted deterministic invitation is refreshed.
