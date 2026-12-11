/**
 * CampusGG demo seed.
 *
 * Default runs seed shared public content only: demo users, 18 public lobbies
 * with chat, forum posts/comments/likes/follows, and the canonical forum
 * channels. They insert missing rows and skip existing ones. They never delete
 * or recreate demo lobbies or forum posts.
 *
 * Viewer-specific fixtures (posts, comments, friends, requests, DMs, and one
 * lobby invitation) run only when DEMO_VIEWER_EMAIL is set. The viewer must be
 * an existing edu-verified account; this script never creates it.
 *
 * `--reset` is the only destructive path. Without DEMO_SEED_CONFIRM=yes it
 * prints a cascade preview and makes no changes. With confirmation it removes
 * demo-owned content, preserves demo user accounts, then seeds again.
 *
 * Usage:
 *   npm run seed:demo
 *   DEMO_VIEWER_EMAIL=you@purdue.edu npm run seed:demo
 *   npm run seed:demo -- --reset
 *   DEMO_SEED_CONFIRM=yes npm run seed:demo -- --reset
 */

const crypto = require('crypto')
const { Client } = require('pg')
const {
  forumChannels,
  demoUsers,
  demoLobbies,
  demoForumPosts,
  demoViewer,
  viewerGameProfiles,
  expectedLobbyDistribution,
  gameAliases,
} = require('./demo-data.cjs')

const ADVISORY_LOCK = [17481, 1]
const RESET = process.argv.includes('--reset')
const RESET_CONFIRMED = process.env.DEMO_SEED_CONFIRM === 'yes'
const DEMO_ACCOUNT_NOTE =
  'Demo accounts are content fixtures and are not meant for interactive login.'

function stableUuid(...parts) {
  const hash = crypto
    .createHash('sha256')
    .update(['campusgg-demo-v1', ...parts].join(':'))
    .digest()
  const bytes = Buffer.from(hash.subarray(0, 16))
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const demoUserId = (key) => stableUuid('user', key)
const demoLobbyId = (key) => stableUuid('lobby', key)
const lobbyMessageId = (lobbyKey, messageKey) =>
  stableUuid('lobby-message', lobbyKey, messageKey)
const forumPostId = (key) => stableUuid('forum-post', key)
const forumCommentId = (postKey, commentKey) =>
  stableUuid('forum-comment', postKey, commentKey)
const connectionId = (viewerId, kind, key) =>
  stableUuid('connection', viewerId, kind, key)
const dmId = (viewerId, threadKey, index) =>
  stableUuid('dm', viewerId, threadKey, String(index))
const inviteId = (viewerId, key) => stableUuid('invite', viewerId, key)

function pairKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

function isSeedOwnedUser(row) {
  return Boolean(
    row && row.username.startsWith('demo_') && /^demo\./i.test(row.email),
  )
}

function canonicalGameName(value) {
  const key = String(value ?? '')
    .trim()
    .toLowerCase()
  if (!key) return ''
  for (const [name, aliases] of Object.entries(gameAliases)) {
    if (name.toLowerCase() === key || aliases.includes(key)) return name
  }
  return String(value).trim()
}

function resolveConfig() {
  const viewerEmail = (process.env.DEMO_VIEWER_EMAIL ?? '').trim()
  let campusDomain = (process.env.DEMO_CAMPUS_DOMAIN ?? '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')

  if (viewerEmail) {
    const at = viewerEmail.lastIndexOf('@')
    if (at < 1 || at === viewerEmail.length - 1) {
      throw new Error(
        'DEMO_VIEWER_EMAIL must be a full email address, for example you@purdue.edu.',
      )
    }
    if (!campusDomain) campusDomain = viewerEmail.slice(at + 1).toLowerCase()
  }

  if (!campusDomain) campusDomain = 'purdue.edu'
  if (
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(
      campusDomain,
    )
  ) {
    throw new Error(`Invalid demo campus domain: ${campusDomain}`)
  }

  return { viewerEmail, campusDomain }
}

function requireUserId(userIds, key) {
  const id = userIds.get(key)
  if (!id) throw new Error(`Unknown demo user key: ${key}`)
  return id
}

async function tableExists(client, name) {
  const result = await client.query(
    'SELECT to_regclass($1) IS NOT NULL AS exists',
    [`public.${name}`],
  )
  return Boolean(result.rows[0]?.exists)
}

async function loadDemoUserIds(client) {
  const result = await client.query(
    `SELECT id FROM users WHERE username ~ '^demo_' AND email ~ '^demo\\.'`,
  )
  return result.rows.map((row) => row.id)
}

function buildSeedIds(viewerId) {
  const postIds = [
    ...demoForumPosts.map((post) => forumPostId(post.key)),
    ...demoViewer.posts.map((post) => forumPostId(post.key)),
  ]
  const commentIds = [
    ...demoForumPosts.flatMap((post) =>
      post.comments.map((comment) => forumCommentId(post.key, comment.key)),
    ),
    ...demoViewer.posts.flatMap((post) =>
      post.comments.map((comment) => forumCommentId(post.key, comment.key)),
    ),
    ...demoViewer.comments.map((comment) =>
      forumCommentId(comment.post, comment.key),
    ),
  ]
  const connectionIds = viewerId
    ? [
        ...demoViewer.friends.map((key) =>
          connectionId(viewerId, 'friend', key),
        ),
        ...demoViewer.incomingRequests.map((key) =>
          connectionId(viewerId, 'incoming', key),
        ),
        ...demoViewer.outgoingRequests.map((key) =>
          connectionId(viewerId, 'outgoing', key),
        ),
      ]
    : []
  const dmIds = viewerId
    ? [
        ...demoViewer.dmThreads.flatMap((thread) =>
          thread.messages.map((message, index) =>
            dmId(viewerId, thread.key, index),
          ),
        ),
        inviteId(viewerId, demoViewer.invitation.key),
      ]
    : []

  return {
    lobbyIds: demoLobbies.map((lobby) => demoLobbyId(lobby.key)),
    postIds,
    commentIds,
    connectionIds,
    dmIds,
    channelIds: forumChannels.map((channel) => channel.id),
  }
}

async function loadViewer(client, email) {
  const result = await client.query(
    `SELECT id, email, username, edu_verified, gaming_profiles
     FROM users
     WHERE LOWER(email) = LOWER($1)`,
    [email],
  )
  if (result.rowCount === 0) {
    throw new Error(
      `DEMO_VIEWER_EMAIL ${email} does not match an existing account. Create and verify the account first; the seed will not create it.`,
    )
  }
  if (result.rowCount > 1) {
    throw new Error(
      `DEMO_VIEWER_EMAIL ${email} matches more than one account. Use an unambiguous verified email.`,
    )
  }
  const viewer = result.rows[0]
  if (!viewer.edu_verified) {
    throw new Error(
      `DEMO_VIEWER_EMAIL ${email} is not edu-verified. Verify the account before running viewer fixtures.`,
    )
  }
  return viewer
}

async function collectResetPreview(
  client,
  demoUserIds,
  seedIds,
  viewerId,
) {
  const count = async (sql, params = []) => {
    const result = await client.query(sql, params)
    return Number(result.rows[0]?.count ?? 0)
  }

  const lobbyIds = (
    await client.query(
      `SELECT id FROM lobbies
       WHERE host_id = ANY($1::uuid[]) OR id = ANY($2::uuid[])`,
      [demoUserIds, seedIds.lobbyIds],
    )
  ).rows.map((row) => row.id)

  const postIds = (
    await client.query(
      `SELECT id FROM forum_posts
       WHERE author_id = ANY($1::uuid[]) OR id = ANY($2::uuid[])`,
      [demoUserIds, seedIds.postIds],
    )
  ).rows.map((row) => row.id)

  const commentIds = (
    await client.query(
      `SELECT id FROM forum_comments
       WHERE post_id = ANY($1::uuid[])
          OR author_id = ANY($2::uuid[])
          OR id = ANY($3::uuid[])`,
      [postIds, demoUserIds, seedIds.commentIds],
    )
  ).rows.map((row) => row.id)

  let channelFollows = await count(
    `SELECT count(*)::int AS count FROM forum_channel_follows
     WHERE user_id = ANY($1::uuid[])`,
    [demoUserIds],
  )
  if (viewerId) {
    channelFollows += await count(
      `SELECT count(*)::int AS count FROM forum_channel_follows
       WHERE user_id = $1 AND channel_id = ANY($2::varchar[])`,
      [viewerId, seedIds.channelIds],
    )
  }

  const preview = {
    demoUsers: demoUserIds.length,
    lobbies: lobbyIds.length,
    lobbyMembers: await count(
      `SELECT count(*)::int AS count FROM lobby_members
       WHERE lobby_id = ANY($1::uuid[]) OR user_id = ANY($2::uuid[])`,
      [lobbyIds, demoUserIds],
    ),
    lobbyMessages: await count(
      `SELECT count(*)::int AS count FROM lobby_messages
       WHERE lobby_id = ANY($1::uuid[]) OR sender_id = ANY($2::uuid[])`,
      [lobbyIds, demoUserIds],
    ),
    forumPosts: postIds.length,
    forumComments: commentIds.length,
    forumPostLikes: await count(
      `SELECT count(*)::int AS count FROM forum_post_likes
       WHERE user_id = ANY($1::uuid[]) OR post_id = ANY($2::uuid[])`,
      [demoUserIds, postIds],
    ),
    forumCommentLikes: await count(
      `SELECT count(*)::int AS count FROM forum_comment_likes
       WHERE user_id = ANY($1::uuid[]) OR comment_id = ANY($2::uuid[])`,
      [demoUserIds, commentIds],
    ),
    forumPostFollows: await count(
      `SELECT count(*)::int AS count FROM forum_post_follows
       WHERE user_id = ANY($1::uuid[]) OR post_id = ANY($2::uuid[])`,
      [demoUserIds, postIds],
    ),
    forumChannelFollows: channelFollows,
    connections: 0,
    directMessages: 0,
    sharedLobbyHistory: 0,
  }

  if (await tableExists(client, 'connections')) {
    preview.connections = await count(
      `SELECT count(*)::int AS count FROM connections
       WHERE requester_id = ANY($1::uuid[])
          OR recipient_id = ANY($1::uuid[])
          OR id = ANY($2::uuid[])`,
      [demoUserIds, seedIds.connectionIds],
    )
  }

  if (await tableExists(client, 'direct_messages')) {
    preview.directMessages = await count(
      `SELECT count(*)::int AS count FROM direct_messages
       WHERE sender_id = ANY($1::uuid[])
          OR recipient_id = ANY($1::uuid[])
          OR id = ANY($2::uuid[])`,
      [demoUserIds, seedIds.dmIds],
    )
  }

  if (await tableExists(client, 'shared_lobby_history')) {
    preview.sharedLobbyHistory = await count(
      `SELECT count(*)::int AS count FROM shared_lobby_history
       WHERE lobby_id = ANY($1::uuid[])`,
      [lobbyIds],
    )
  }

  return preview
}

function printResetPreview(preview) {
  console.log('Reset preview — no changes made.')
  console.table([
    { item: 'Demo user accounts (preserved)', count: preview.demoUsers },
    { item: 'Lobbies', count: preview.lobbies },
    { item: 'Lobby memberships', count: preview.lobbyMembers },
    { item: 'Lobby chat messages', count: preview.lobbyMessages },
    { item: 'Forum posts', count: preview.forumPosts },
    { item: 'Forum comments', count: preview.forumComments },
    { item: 'Forum post likes', count: preview.forumPostLikes },
    { item: 'Forum comment likes', count: preview.forumCommentLikes },
    { item: 'Forum post follows', count: preview.forumPostFollows },
    { item: 'Forum channel follows', count: preview.forumChannelFollows },
    { item: 'Connections', count: preview.connections },
    { item: 'Direct messages', count: preview.directMessages },
    { item: 'Shared lobby history rows', count: preview.sharedLobbyHistory },
  ])
  console.log(
    'Demo user accounts are preserved; their seeded content is removed.',
  )
  console.log(
    'To apply: set DEMO_SEED_CONFIRM=yes and run `npm run seed:demo -- --reset`.',
  )
}

async function applyReset(client, demoUserIds, seedIds, viewerId) {
  const hasConnections = await tableExists(client, 'connections')
  const hasDms = await tableExists(client, 'direct_messages')
  const hasHistory = await tableExists(client, 'shared_lobby_history')

  const lobbyIds = (
    await client.query(
      `SELECT id FROM lobbies
       WHERE host_id = ANY($1::uuid[]) OR id = ANY($2::uuid[])`,
      [demoUserIds, seedIds.lobbyIds],
    )
  ).rows.map((row) => row.id)

  const postIds = (
    await client.query(
      `SELECT id FROM forum_posts
       WHERE author_id = ANY($1::uuid[]) OR id = ANY($2::uuid[])`,
      [demoUserIds, seedIds.postIds],
    )
  ).rows.map((row) => row.id)

  const commentIds = (
    await client.query(
      `SELECT id FROM forum_comments
       WHERE post_id = ANY($1::uuid[])
          OR author_id = ANY($2::uuid[])
          OR id = ANY($3::uuid[])`,
      [postIds, demoUserIds, seedIds.commentIds],
    )
  ).rows.map((row) => row.id)

  if (hasHistory) {
    await client.query(
      `DELETE FROM shared_lobby_history WHERE lobby_id = ANY($1::uuid[])`,
      [lobbyIds],
    )
  }

  if (hasDms) {
    await client.query(
      `DELETE FROM direct_messages
       WHERE sender_id = ANY($1::uuid[])
          OR recipient_id = ANY($1::uuid[])
          OR id = ANY($2::uuid[])`,
      [demoUserIds, seedIds.dmIds],
    )
  }

  if (hasConnections) {
    await client.query(
      `DELETE FROM connections
       WHERE requester_id = ANY($1::uuid[])
          OR recipient_id = ANY($1::uuid[])
          OR id = ANY($2::uuid[])`,
      [demoUserIds, seedIds.connectionIds],
    )
  }

  await client.query(
    `DELETE FROM forum_comment_likes
     WHERE user_id = ANY($1::uuid[]) OR comment_id = ANY($2::uuid[])`,
    [demoUserIds, commentIds],
  )
  await client.query(
    `DELETE FROM forum_post_likes
     WHERE user_id = ANY($1::uuid[]) OR post_id = ANY($2::uuid[])`,
    [demoUserIds, postIds],
  )
  await client.query(
    `DELETE FROM forum_post_follows
     WHERE user_id = ANY($1::uuid[]) OR post_id = ANY($2::uuid[])`,
    [demoUserIds, postIds],
  )
  await client.query(
    `DELETE FROM forum_channel_follows WHERE user_id = ANY($1::uuid[])`,
    [demoUserIds],
  )
  if (viewerId) {
    await client.query(
      `DELETE FROM forum_channel_follows
       WHERE user_id = $1 AND channel_id = ANY($2::varchar[])`,
      [viewerId, seedIds.channelIds],
    )
  }

  // Detach real replies before deleting demo comments so NO ACTION parent
  // references do not block the reset.
  await client.query(
    `UPDATE forum_comments
     SET parent_reply_id = NULL
     WHERE parent_reply_id = ANY($1::uuid[]) AND id <> ALL($1::uuid[])`,
    [commentIds],
  )
  await client.query(
    `DELETE FROM forum_comments WHERE id = ANY($1::uuid[])`,
    [commentIds],
  )
  await client.query(`DELETE FROM forum_posts WHERE id = ANY($1::uuid[])`, [
    postIds,
  ])

  await client.query(
    `DELETE FROM lobby_messages
     WHERE lobby_id = ANY($1::uuid[]) OR sender_id = ANY($2::uuid[])`,
    [lobbyIds, demoUserIds],
  )
  await client.query(
    `DELETE FROM lobby_members
     WHERE lobby_id = ANY($1::uuid[]) OR user_id = ANY($2::uuid[])`,
    [lobbyIds, demoUserIds],
  )
  await client.query(`DELETE FROM lobbies WHERE id = ANY($1::uuid[])`, [
    lobbyIds,
  ])
}

async function ensureForumChannels(client) {
  for (const channel of forumChannels) {
    await client.query(
      `INSERT INTO forum_channels (id, slug, name, aliases)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [channel.id, channel.id, channel.name, channel.aliases],
    )
  }
}

async function ensureDemoUsers(client, campusDomain) {
  const ids = new Map()
  let created = 0

  for (const user of demoUsers) {
    const email = `demo.${user.key}@${campusDomain}`
    const result = await client.query(
      `SELECT id, email, username FROM users
       WHERE username = $1 OR LOWER(email) = LOWER($2)`,
      [user.username, email],
    )
    const byUsername = result.rows.find((row) => row.username === user.username)
    const byEmail = result.rows.find(
      (row) => row.email.toLowerCase() === email.toLowerCase(),
    )

    if (byUsername && !isSeedOwnedUser(byUsername)) {
      throw new Error(
        `Refusing to modify ${byUsername.username}: it is not a seed-owned demo account.`,
      )
    }
    if (byUsername && byEmail && byUsername.id !== byEmail.id) {
      throw new Error(
        `Cannot normalize ${user.username}: ${email} belongs to another account.`,
      )
    }
    if (!byUsername && byEmail) {
      throw new Error(
        `Cannot create ${user.username}: ${email} is already used by ${byEmail.username}.`,
      )
    }

    if (byUsername) {
      await client.query(
        `UPDATE users
         SET email = $2,
             username = $3,
             display_name = $4,
             bio = $5,
             edu_verified = true,
             gaming_profiles = $6::jsonb,
             updated_at = now()
         WHERE id = $1`,
        [
          byUsername.id,
          email,
          user.username,
          user.displayName,
          user.bio,
          JSON.stringify(user.profiles),
        ],
      )
      ids.set(user.key, byUsername.id)
    } else {
      const id = demoUserId(user.key)
      await client.query(
        `INSERT INTO users
           (id, email, username, display_name, bio, edu_verified, gaming_profiles)
         VALUES ($1, $2, $3, $4, $5, true, $6::jsonb)
         ON CONFLICT DO NOTHING`,
        [
          id,
          email,
          user.username,
          user.displayName,
          user.bio,
          JSON.stringify(user.profiles),
        ],
      )
      const inserted = await client.query(
        'SELECT id FROM users WHERE username = $1',
        [user.username],
      )
      if (inserted.rowCount !== 1) {
        throw new Error(`Failed to create demo user ${user.username}.`)
      }
      ids.set(user.key, inserted.rows[0].id)
      created += 1
    }
  }

  return { ids, created }
}

async function ensureViewerProfiles(client, viewer) {
  const existing = Array.isArray(viewer.gaming_profiles)
    ? viewer.gaming_profiles
    : []
  const existingGames = new Set(
    existing.map((profile) => canonicalGameName(profile.game).toLowerCase()),
  )
  const additions = viewerGameProfiles.filter(
    (profile) => !existingGames.has(profile.game.toLowerCase()),
  )
  if (additions.length === 0) return 0

  const next = [...existing, ...additions]
  await client.query(
    `UPDATE users SET gaming_profiles = $1::jsonb, updated_at = now()
     WHERE id = $2`,
    [JSON.stringify(next), viewer.id],
  )
  viewer.gaming_profiles = next
  return additions.length
}

async function findLobby(client, hostId, name) {
  const result = await client.query(
    `SELECT id, created_at, participant_limit, visibility
     FROM lobbies
     WHERE host_id = $1 AND lobby_name = $2
     ORDER BY created_at ASC
     LIMIT 1`,
    [hostId, name],
  )
  return result.rows[0] ?? null
}

async function ensureLobby(client, lobby, hostId) {
  let existing = await findLobby(client, hostId, lobby.name)
  let created = false

  if (!existing) {
    const id = demoLobbyId(lobby.key)
    const result = await client.query(
      `INSERT INTO lobbies
         (id, lobby_name, subtitle, details, tags, game, skill_level,
          needed_roles, participant_limit, visibility, created_at, updated_at,
          host_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'public',
               (now() - ($10::int * interval '1 minute'))::timestamp,
               (now() - ($10::int * interval '1 minute'))::timestamp,
               $11)
       ON CONFLICT (id) DO NOTHING`,
      [
        id,
        lobby.name,
        lobby.subtitle,
        lobby.details,
        lobby.tags,
        lobby.game,
        lobby.skillLevel,
        lobby.neededRoles,
        lobby.participantLimit,
        lobby.ageMinutes,
        hostId,
      ],
    )
    created = result.rowCount > 0
    existing = await findLobby(client, hostId, lobby.name)
    if (!existing) throw new Error(`Failed to create lobby ${lobby.name}.`)
  }

  return { id: existing.id, created }
}

async function ensureMembership(client, lobbyId, userId, role) {
  const existing = await client.query(
    'SELECT id, lobby_id FROM lobby_members WHERE user_id = $1',
    [userId],
  )

  if (existing.rowCount > 0) {
    const row = existing.rows[0]
    if (row.lobby_id !== lobbyId) {
      throw new Error(
        'A demo user is already in another lobby. Run the reset preview and apply it once to retire legacy demo lobbies, then retry.',
      )
    }
    await client.query(
      `UPDATE lobby_members lm
       SET joined_at = l.created_at
       FROM lobbies l
       WHERE lm.id = $1 AND lm.lobby_id = l.id AND lm.joined_at > l.created_at`,
      [row.id],
    )
    if (role === 'host') {
      await client.query(
        `UPDATE lobby_members SET role = 'host'
         WHERE id = $1 AND role <> 'host'`,
        [row.id],
      )
    }
    return false
  }

  const result = await client.query(
    `INSERT INTO lobby_members (lobby_id, user_id, role, joined_at)
     SELECT $1, $2, $3, l.created_at
     FROM lobbies l WHERE l.id = $1
     ON CONFLICT DO NOTHING`,
    [lobbyId, userId, role],
  )
  if (result.rowCount === 0) {
    throw new Error(`Failed to add a member to lobby ${lobbyId}.`)
  }
  return true
}

async function ensureLobbyMessage(client, lobbyId, message) {
  const id = lobbyMessageId(message.lobbyKey, message.key)
  const result = await client.query(
    `INSERT INTO lobby_messages (id, lobby_id, sender_id, content, created_at)
     SELECT $1, $2, $3, $4,
            GREATEST(
              now() - ($5::int * interval '1 minute'),
              l.created_at::timestamptz
            )
     FROM lobbies l WHERE l.id = $2
     ON CONFLICT (id) DO NOTHING`,
    [id, lobbyId, message.senderId, message.content, message.minutesAgo],
  )
  if (result.rowCount === 0) {
    const existing = await client.query(
      'SELECT id FROM lobby_messages WHERE id = $1',
      [id],
    )
    if (existing.rowCount === 0) {
      throw new Error(`Failed to create lobby message ${message.key}.`)
    }
  }
  return id
}

async function seedLobbies(client, userIds) {
  const seeded = []

  for (const lobby of demoLobbies) {
    const hostId = requireUserId(userIds, lobby.host)
    const { id, created } = await ensureLobby(client, lobby, hostId)
    await ensureMembership(client, id, hostId, 'host')

    for (const memberKey of lobby.members) {
      await ensureMembership(
        client,
        id,
        requireUserId(userIds, memberKey),
        'member',
      )
    }

    const memberKeys = new Set([lobby.host, ...lobby.members])
    const messageIds = []
    for (const message of lobby.messages) {
      if (!memberKeys.has(message.sender)) {
        throw new Error(
          `Chat sender ${message.sender} is not a member of ${lobby.name}.`,
        )
      }
      messageIds.push(
        await ensureLobbyMessage(client, id, {
          ...message,
          lobbyKey: lobby.key,
          senderId: requireUserId(userIds, message.sender),
        }),
      )
    }

    seeded.push({
      key: lobby.key,
      id,
      name: lobby.name,
      game: lobby.game,
      hostKey: lobby.host,
      memberKeys: [...memberKeys],
      messageIds,
      created,
    })
  }

  return seeded
}

async function ensurePost(client, post, authorId) {
  const id = forumPostId(post.key)
  await client.query(
    `INSERT INTO forum_posts
       (id, title, content, game, author_id, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5,
             (now() - ($6::int * interval '1 minute'))::timestamp,
             (now() - ($6::int * interval '1 minute'))::timestamp)
     ON CONFLICT (id) DO NOTHING`,
    [id, post.title, post.content, post.game, authorId, post.ageMinutes],
  )
  const existing = await client.query(
    'SELECT id FROM forum_posts WHERE id = $1',
    [id],
  )
  if (existing.rowCount === 0) {
    throw new Error(`Failed to create forum post ${post.key}.`)
  }
  return id
}

async function ensureComment(client, postId, postKey, comment, authorId) {
  const id = forumCommentId(postKey, comment.key)
  await client.query(
    `INSERT INTO forum_comments
       (id, content, post_id, author_id, created_at, updated_at, parent_reply_id)
     SELECT $1, $2, $3, $4,
            GREATEST(
              (now() - ($5::int * interval '1 minute'))::timestamp,
              p.created_at
            ),
            GREATEST(
              (now() - ($5::int * interval '1 minute'))::timestamp,
              p.created_at
            ),
            NULL
     FROM forum_posts p WHERE p.id = $3
     ON CONFLICT (id) DO NOTHING`,
    [id, comment.content, postId, authorId, comment.ageMinutes],
  )
  const existing = await client.query(
    'SELECT id FROM forum_comments WHERE id = $1',
    [id],
  )
  if (existing.rowCount === 0) {
    throw new Error(`Failed to create forum comment ${comment.key}.`)
  }

  if (comment.parent) {
    const parentId = forumCommentId(postKey, comment.parent)
    await client.query(
      `UPDATE forum_comments child
       SET parent_reply_id = $2,
           created_at = GREATEST(
             child.created_at,
             parent.created_at + interval '1 minute'
           ),
           updated_at = GREATEST(
             child.updated_at,
             parent.created_at + interval '1 minute'
           )
       FROM forum_comments parent
       WHERE child.id = $1
         AND parent.id = $2
         AND child.parent_reply_id IS NULL`,
      [id, parentId],
    )
  }

  return id
}

async function ensurePostLike(client, postId, userId) {
  await client.query(
    `INSERT INTO forum_post_likes (post_id, user_id, created_at)
     SELECT $1, $2, p.created_at FROM forum_posts p WHERE p.id = $1
     ON CONFLICT DO NOTHING`,
    [postId, userId],
  )
}

async function ensureCommentLike(client, commentId, userId) {
  await client.query(
    `INSERT INTO forum_comment_likes (comment_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [commentId, userId],
  )
}

async function ensurePostFollow(client, postId, userId) {
  await client.query(
    `INSERT INTO forum_post_follows (user_id, post_id, created_at)
     VALUES ($1, $2, now())
     ON CONFLICT DO NOTHING`,
    [userId, postId],
  )
}

async function ensureChannelFollow(client, channelId, userId) {
  await client.query(
    `INSERT INTO forum_channel_follows (user_id, channel_id, created_at)
     VALUES ($1, $2, now() - interval '7 days')
     ON CONFLICT DO NOTHING`,
    [userId, channelId],
  )
}

async function seedForum(client, userIds, viewer) {
  const postIdByKey = new Map()
  const commentIdByPost = new Map()

  const resolveUser = (key) => {
    if (key === 'viewer') {
      if (!viewer) {
        throw new Error('Viewer content requires DEMO_VIEWER_EMAIL.')
      }
      return viewer.id
    }
    return requireUserId(userIds, key)
  }

  for (const post of demoForumPosts) {
    const postId = await ensurePost(client, post, resolveUser(post.author))
    postIdByKey.set(post.key, postId)

    const comments = new Map()
    for (const comment of post.comments) {
      const commentId = await ensureComment(
        client,
        postId,
        post.key,
        comment,
        resolveUser(comment.author),
      )
      comments.set(comment.key, commentId)
      for (const likeKey of comment.likedBy ?? []) {
        await ensureCommentLike(client, commentId, resolveUser(likeKey))
      }
    }
    commentIdByPost.set(post.key, comments)

    for (const likeKey of post.likedBy ?? []) {
      await ensurePostLike(client, postId, resolveUser(likeKey))
    }
    for (const followKey of post.followedBy ?? []) {
      await ensurePostFollow(client, postId, resolveUser(followKey))
    }
  }

  return { postIdByKey, commentIdByPost }
}

async function seedViewerPosts(client, userIds, viewer) {
  const postIdByKey = new Map()
  const commentIdByPost = new Map()

  for (const post of demoViewer.posts) {
    const postId = await ensurePost(client, post, viewer.id)
    postIdByKey.set(post.key, postId)

    const comments = new Map()
    for (const comment of post.comments) {
      const commentId = await ensureComment(
        client,
        postId,
        post.key,
        comment,
        requireUserId(userIds, comment.author),
      )
      comments.set(comment.key, commentId)
      for (const likeKey of comment.likedBy ?? []) {
        const likeUserId =
          likeKey === 'viewer' ? viewer.id : requireUserId(userIds, likeKey)
        await ensureCommentLike(client, commentId, likeUserId)
      }
    }
    commentIdByPost.set(post.key, comments)

    for (const likeKey of post.likedBy ?? []) {
      await ensurePostLike(client, postId, requireUserId(userIds, likeKey))
    }
    for (const followKey of post.followedBy ?? []) {
      await ensurePostFollow(client, postId, requireUserId(userIds, followKey))
    }
  }

  return { postIdByKey, commentIdByPost }
}

async function seedViewerComments(
  client,
  postIdByKey,
  commentIdByPost,
  userIds,
  viewer,
) {
  for (const comment of demoViewer.comments) {
    const postId = postIdByKey.get(comment.post)
    if (!postId) {
      throw new Error(
        `Viewer comment references missing forum post ${comment.post}.`,
      )
    }
    const commentId = await ensureComment(
      client,
      postId,
      comment.post,
      comment,
      viewer.id,
    )
    const comments = commentIdByPost.get(comment.post) ?? new Map()
    comments.set(comment.key, commentId)
    commentIdByPost.set(comment.post, comments)

    for (const likeKey of comment.likedBy ?? []) {
      await ensureCommentLike(client, commentId, requireUserId(userIds, likeKey))
    }
  }
}

async function seedViewerLikesFollows(
  client,
  postIdByKey,
  commentIdByPost,
  viewer,
) {
  for (const channelId of demoViewer.channelFollows) {
    await ensureChannelFollow(client, channelId, viewer.id)
  }
  for (const postKey of demoViewer.postFollows) {
    const postId = postIdByKey.get(postKey)
    if (!postId) {
      throw new Error(`Viewer follow references missing post ${postKey}.`)
    }
    await ensurePostFollow(client, postId, viewer.id)
  }
  for (const postKey of demoViewer.postLikes) {
    const postId = postIdByKey.get(postKey)
    if (!postId) {
      throw new Error(`Viewer like references missing post ${postKey}.`)
    }
    await ensurePostLike(client, postId, viewer.id)
  }
  for (const item of demoViewer.commentLikes) {
    const commentId = commentIdByPost.get(item.post)?.get(item.comment)
    if (!commentId) {
      throw new Error(
        `Viewer comment like references missing comment ${item.post}/${item.comment}.`,
      )
    }
    await ensureCommentLike(client, commentId, viewer.id)
  }
}

async function upsertConnection(
  client,
  id,
  requesterId,
  recipientId,
  status,
  ageDays,
) {
  await client.query(
    `INSERT INTO connections
       (id, requester_id, recipient_id, pair_key, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5,
             now() - ($6::int * interval '1 day'),
             now() - ($6::int * interval '1 day'))
     ON CONFLICT (pair_key) DO UPDATE SET
       status = EXCLUDED.status,
       updated_at = EXCLUDED.updated_at`,
    [
      id,
      requesterId,
      recipientId,
      pairKey(requesterId, recipientId),
      status,
      ageDays,
    ],
  )
}

async function seedViewerConnections(client, userIds, viewer) {
  for (const key of demoViewer.friends) {
    const otherId = requireUserId(userIds, key)
    await upsertConnection(
      client,
      connectionId(viewer.id, 'friend', key),
      viewer.id,
      otherId,
      'accepted',
      7,
    )
  }
  for (const key of demoViewer.incomingRequests) {
    const otherId = requireUserId(userIds, key)
    await upsertConnection(
      client,
      connectionId(viewer.id, 'incoming', key),
      otherId,
      viewer.id,
      'pending',
      1,
    )
  }
  for (const key of demoViewer.outgoingRequests) {
    const otherId = requireUserId(userIds, key)
    await upsertConnection(
      client,
      connectionId(viewer.id, 'outgoing', key),
      viewer.id,
      otherId,
      'pending',
      1,
    )
  }
}

async function ensureDmMessage(client, options) {
  const {
    id,
    senderId,
    recipientId,
    content,
    minutesAgo,
    readDelayMinutes,
    inviteLobbyId = null,
  } = options
  const result = await client.query(
    `INSERT INTO direct_messages
       (id, sender_id, recipient_id, pair_key, content, created_at, read_at,
        invite_lobby_id, invite_accepted_at)
     VALUES ($1, $2, $3, $4, $5,
             now() - ($6::int * interval '1 minute'),
             CASE
               WHEN $7::int IS NULL THEN NULL
               ELSE LEAST(
                 now(),
                 now() - (($6::int - $7::int) * interval '1 minute')
               )
             END,
             $8, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [
      id,
      senderId,
      recipientId,
      pairKey(senderId, recipientId),
      content,
      minutesAgo,
      readDelayMinutes,
      inviteLobbyId,
    ],
  )
  if (result.rowCount === 0) {
    const existing = await client.query(
      'SELECT id FROM direct_messages WHERE id = $1',
      [id],
    )
    if (existing.rowCount === 0) {
      throw new Error(`Failed to create direct message ${id}.`)
    }
  }
}

async function seedViewerDms(client, userIds, viewer) {
  for (const thread of demoViewer.dmThreads) {
    const otherId = requireUserId(userIds, thread.with)
    for (const [index, message] of thread.messages.entries()) {
      const fromViewer = message.from === 'viewer'
      await ensureDmMessage(client, {
        id: dmId(viewer.id, thread.key, index),
        senderId: fromViewer ? viewer.id : otherId,
        recipientId: fromViewer ? otherId : viewer.id,
        content: message.content,
        minutesAgo: message.minutesAgo,
        readDelayMinutes: message.unread ? null : fromViewer ? 1 : 2,
      })
    }
  }
}

async function ensureInvite(client, userIds, viewer, seededLobbies) {
  const invitation = demoViewer.invitation
  const senderId = requireUserId(userIds, invitation.sender)
  const lobby = seededLobbies.find((item) => item.key === invitation.lobby)
  if (!lobby) {
    throw new Error(`Invite references missing lobby ${invitation.lobby}.`)
  }

  const id = inviteId(viewer.id, invitation.key)
  const existing = await client.query(
    'SELECT id, invite_accepted_at FROM direct_messages WHERE id = $1',
    [id],
  )

  if (existing.rowCount === 0) {
    const result = await client.query(
      `INSERT INTO direct_messages
         (id, sender_id, recipient_id, pair_key, content, created_at, read_at,
          invite_lobby_id, invite_accepted_at)
       SELECT $1, $2, $3, $4, $5,
              GREATEST(
                now() - ($6::int * interval '1 minute'),
                lm.joined_at::timestamptz
              ),
              NULL, $7, NULL
       FROM lobby_members lm
       WHERE lm.lobby_id = $7 AND lm.user_id = $2
       ON CONFLICT (id) DO NOTHING`,
      [
        id,
        senderId,
        viewer.id,
        pairKey(senderId, viewer.id),
        invitation.content,
        invitation.minutesAgo,
        lobby.id,
      ],
    )
    if (result.rowCount === 0) {
      throw new Error(
        `Failed to create invite ${invitation.key}: sender is not a member of ${lobby.name}.`,
      )
    }
  } else if (existing.rows[0].invite_accepted_at == null) {
    await client.query(
      `UPDATE direct_messages
       SET invite_lobby_id = COALESCE(invite_lobby_id, $2)
       WHERE id = $1`,
      [id, lobby.id],
    )
    await client.query(
      `UPDATE direct_messages dm
       SET created_at = GREATEST(
             now() - ($2::int * interval '1 minute'),
             lm.joined_at::timestamptz
           ),
           read_at = NULL
       FROM lobby_members lm
       WHERE dm.id = $1
         AND dm.invite_accepted_at IS NULL
         AND lm.lobby_id = dm.invite_lobby_id
         AND lm.user_id = dm.sender_id`,
      [id, invitation.minutesAgo],
    )
  }

  return id
}

async function assertSeed(client, state) {
  if (state.seededLobbies.length !== demoLobbies.length) {
    throw new Error(
      `Seeded ${state.seededLobbies.length} lobbies, expected ${demoLobbies.length}.`,
    )
  }

  const distribution = {}
  for (const lobby of state.seededLobbies) {
    distribution[lobby.game] = (distribution[lobby.game] ?? 0) + 1
  }
  for (const [game, expected] of Object.entries(expectedLobbyDistribution)) {
    if ((distribution[game] ?? 0) !== expected) {
      throw new Error(
        `Lobby distribution for ${game} is ${distribution[game] ?? 0}, expected ${expected}.`,
      )
    }
  }

  const lobbyIds = state.seededLobbies.map((lobby) => lobby.id)
  const lobbyRows = await client.query(
    `SELECT l.id, l.lobby_name, l.participant_limit, l.visibility,
            (SELECT count(*)::int FROM lobby_members m WHERE m.lobby_id = l.id)
              AS member_count
     FROM lobbies l
     WHERE l.id = ANY($1::uuid[])`,
    [lobbyIds],
  )
  if (lobbyRows.rowCount !== state.seededLobbies.length) {
    throw new Error(
      `Expected ${state.seededLobbies.length} seeded lobby rows, found ${lobbyRows.rowCount}.`,
    )
  }
  for (const row of lobbyRows.rows) {
    if (row.visibility !== 'public') {
      throw new Error(`Lobby ${row.lobby_name} is not public.`)
    }
    if (row.member_count < 1) {
      throw new Error(`Lobby ${row.lobby_name} has no members.`)
    }
    if (
      row.participant_limit != null &&
      row.member_count >= row.participant_limit
    ) {
      throw new Error(
        `Lobby ${row.lobby_name} is full (${row.member_count}/${row.participant_limit}).`,
      )
    }
  }

  const byName = new Map(lobbyRows.rows.map((row) => [row.lobby_name, row]))
  for (const [name, expectedMembers, expectedLimit] of [
    ['Rocket League Doubles', 1, 2],
    ['Rocket League 3v3', 2, 3],
    ['It Takes Two Co-op', 1, 2],
  ]) {
    const row = byName.get(name)
    if (!row) throw new Error(`Required lobby ${name} is missing.`)
    if (
      row.member_count !== expectedMembers ||
      row.participant_limit !== expectedLimit
    ) {
      throw new Error(
        `Required lobby ${name} is ${row.member_count}/${row.participant_limit}, expected ${expectedMembers}/${expectedLimit}.`,
      )
    }
  }

  const hostMissing = await client.query(
    `SELECT l.id, l.lobby_name
     FROM lobbies l
     LEFT JOIN lobby_members lm
       ON lm.lobby_id = l.id AND lm.user_id = l.host_id
     WHERE l.id = ANY($1::uuid[]) AND lm.id IS NULL`,
    [lobbyIds],
  )
  if (hostMissing.rowCount > 0) {
    throw new Error(
      `Host membership is missing for: ${hostMissing.rows
        .map((row) => row.lobby_name)
        .join(', ')}.`,
    )
  }

  const messageIds = state.seededLobbies.flatMap((lobby) => lobby.messageIds)
  const nonMemberSenders = await client.query(
    `SELECT m.id, m.lobby_id, m.sender_id
     FROM lobby_messages m
     LEFT JOIN lobby_members lm
       ON lm.lobby_id = m.lobby_id AND lm.user_id = m.sender_id
     WHERE m.id = ANY($1::uuid[]) AND lm.id IS NULL`,
    [messageIds],
  )
  if (nonMemberSenders.rowCount > 0) {
    throw new Error(
      `${nonMemberSenders.rowCount} seeded chat message(s) have a sender who is not a lobby member.`,
    )
  }

  const expectedMemberships = demoLobbies.reduce(
    (total, lobby) => total + 1 + lobby.members.length,
    0,
  )
  const membershipCount = await client.query(
    `SELECT count(*)::int AS count FROM lobby_members
     WHERE lobby_id = ANY($1::uuid[])`,
    [lobbyIds],
  )
  if (Number(membershipCount.rows[0].count) !== expectedMemberships) {
    throw new Error(
      `Seeded memberships are ${membershipCount.rows[0].count}, expected ${expectedMemberships}.`,
    )
  }

  const postCount = await client.query(
    'SELECT count(*)::int AS count FROM forum_posts WHERE id = ANY($1::uuid[])',
    [state.postIds],
  )
  if (Number(postCount.rows[0].count) !== state.postIds.length) {
    throw new Error(
      `Seeded forum posts are ${postCount.rows[0].count}, expected ${state.postIds.length}.`,
    )
  }

  const commentCount = await client.query(
    'SELECT count(*)::int AS count FROM forum_comments WHERE id = ANY($1::uuid[])',
    [state.commentIds],
  )
  if (Number(commentCount.rows[0].count) !== state.commentIds.length) {
    throw new Error(
      `Seeded forum comments are ${commentCount.rows[0].count}, expected ${state.commentIds.length}.`,
    )
  }

  if (state.viewer) {
    await assertViewerSeed(client, state)
  }

  return { distribution }
}

async function assertViewerSeed(client, state) {
  const viewer = state.viewer
  const demoIds = [...state.userIds.values()]

  const connections = await client.query(
    `SELECT status, count(*)::int AS count
     FROM connections
     WHERE (requester_id = $1 AND recipient_id = ANY($2::uuid[]))
        OR (recipient_id = $1 AND requester_id = ANY($2::uuid[]))
     GROUP BY status`,
    [viewer.id, demoIds],
  )
  const byStatus = Object.fromEntries(
    connections.rows.map((row) => [row.status, Number(row.count)]),
  )
  if ((byStatus.accepted ?? 0) !== demoViewer.friends.length) {
    throw new Error(
      `Viewer friends are ${byStatus.accepted ?? 0}, expected ${demoViewer.friends.length}.`,
    )
  }
  const expectedPending =
    demoViewer.incomingRequests.length + demoViewer.outgoingRequests.length
  if ((byStatus.pending ?? 0) !== expectedPending) {
    throw new Error(
      `Viewer pending requests are ${byStatus.pending ?? 0}, expected ${expectedPending}.`,
    )
  }

  const expectedDms =
    demoViewer.dmThreads.reduce(
      (total, thread) => total + thread.messages.length,
      0,
    ) + 1
  const dmCount = await client.query(
    `SELECT count(*)::int AS count
     FROM direct_messages
     WHERE (sender_id = $1 AND recipient_id = ANY($2::uuid[]))
        OR (recipient_id = $1 AND sender_id = ANY($2::uuid[]))`,
    [viewer.id, demoIds],
  )
  if (Number(dmCount.rows[0].count) !== expectedDms) {
    throw new Error(
      `Viewer direct messages are ${dmCount.rows[0].count}, expected ${expectedDms}.`,
    )
  }

  const invite = await client.query(
    `SELECT dm.created_at, dm.read_at, dm.invite_accepted_at, lm.joined_at,
            EXTRACT(EPOCH FROM (now() - dm.created_at)) AS age_seconds,
            dm.created_at >= lm.joined_at::timestamptz AS after_join
     FROM direct_messages dm
     JOIN lobby_members lm
       ON lm.lobby_id = dm.invite_lobby_id AND lm.user_id = dm.sender_id
     WHERE dm.id = $1`,
    [inviteId(viewer.id, demoViewer.invitation.key)],
  )
  if (invite.rowCount !== 1) {
    throw new Error('The seeded lobby invitation is missing.')
  }
  const inviteRow = invite.rows[0]
  if (inviteRow.invite_accepted_at == null) {
    if (inviteRow.read_at != null) {
      throw new Error('The unaccepted demo invitation should be unread.')
    }
    const ageSeconds = Number(inviteRow.age_seconds)
    if (!(ageSeconds >= 0 && ageSeconds <= 3600)) {
      throw new Error(
        `The demo invitation is ${Math.round(ageSeconds / 60)} minutes old; expected within 60 minutes.`,
      )
    }
    if (!inviteRow.after_join) {
      throw new Error(
        'The demo invitation was created before the inviter joined the lobby.',
      )
    }
  }

  const viewerPostIds = demoViewer.posts.map((post) => forumPostId(post.key))
  const viewerPostCount = await client.query(
    `SELECT count(*)::int AS count FROM forum_posts
     WHERE author_id = $1 AND id = ANY($2::uuid[])`,
    [viewer.id, viewerPostIds],
  )
  if (Number(viewerPostCount.rows[0].count) !== demoViewer.posts.length) {
    throw new Error(
      `Viewer posts are ${viewerPostCount.rows[0].count}, expected ${demoViewer.posts.length}.`,
    )
  }

  const viewerCommentIds = demoViewer.comments.map((comment) =>
    forumCommentId(comment.post, comment.key),
  )
  const viewerCommentCount = await client.query(
    `SELECT count(*)::int AS count FROM forum_comments
     WHERE author_id = $1 AND id = ANY($2::uuid[])`,
    [viewer.id, viewerCommentIds],
  )
  if (Number(viewerCommentCount.rows[0].count) !== demoViewer.comments.length) {
    throw new Error(
      `Viewer comments are ${viewerCommentCount.rows[0].count}, expected ${demoViewer.comments.length}.`,
    )
  }

  const commentsOnViewerPosts = await client.query(
    `SELECT count(*)::int AS count FROM forum_comments
     WHERE post_id = ANY($1::uuid[]) AND author_id = ANY($2::uuid[])`,
    [viewerPostIds, demoIds],
  )
  const expectedCommentsOnViewerPosts = demoViewer.posts.reduce(
    (total, post) => total + post.comments.length,
    0,
  )
  if (
    Number(commentsOnViewerPosts.rows[0].count) !==
    expectedCommentsOnViewerPosts
  ) {
    throw new Error(
      `Comments on viewer posts are ${commentsOnViewerPosts.rows[0].count}, expected ${expectedCommentsOnViewerPosts}.`,
    )
  }

  const channelFollowCount = await client.query(
    `SELECT count(*)::int AS count FROM forum_channel_follows
     WHERE user_id = $1 AND channel_id = ANY($2::varchar[])`,
    [viewer.id, demoViewer.channelFollows],
  )
  if (
    Number(channelFollowCount.rows[0].count) !==
    demoViewer.channelFollows.length
  ) {
    throw new Error(
      `Viewer channel follows are ${channelFollowCount.rows[0].count}, expected ${demoViewer.channelFollows.length}.`,
    )
  }

  const postFollowCount = await client.query(
    `SELECT count(*)::int AS count FROM forum_post_follows
     WHERE user_id = $1 AND post_id = ANY($2::uuid[])`,
    [
      viewer.id,
      demoViewer.postFollows.map((postKey) => state.postIdByKey.get(postKey)),
    ],
  )
  if (
    Number(postFollowCount.rows[0].count) !== demoViewer.postFollows.length
  ) {
    throw new Error(
      `Viewer post follows are ${postFollowCount.rows[0].count}, expected ${demoViewer.postFollows.length}.`,
    )
  }

  const postLikeCount = await client.query(
    `SELECT count(*)::int AS count FROM forum_post_likes
     WHERE user_id = $1 AND post_id = ANY($2::uuid[])`,
    [
      viewer.id,
      demoViewer.postLikes.map((postKey) => state.postIdByKey.get(postKey)),
    ],
  )
  if (Number(postLikeCount.rows[0].count) !== demoViewer.postLikes.length) {
    throw new Error(
      `Viewer post likes are ${postLikeCount.rows[0].count}, expected ${demoViewer.postLikes.length}.`,
    )
  }

  const commentLikeIds = demoViewer.commentLikes.map((item) =>
    state.commentIdByPost.get(item.post)?.get(item.comment),
  )
  const commentLikeCount = await client.query(
    `SELECT count(*)::int AS count FROM forum_comment_likes
     WHERE user_id = $1 AND comment_id = ANY($2::uuid[])`,
    [viewer.id, commentLikeIds],
  )
  if (
    Number(commentLikeCount.rows[0].count) !== demoViewer.commentLikes.length
  ) {
    throw new Error(
      `Viewer comment likes are ${commentLikeCount.rows[0].count}, expected ${demoViewer.commentLikes.length}.`,
    )
  }
}

async function collectSummary(client, state) {
  const demoUserCount = await client.query(
    `SELECT count(*)::int AS count FROM users
     WHERE username ~ '^demo_' AND email ~ '^demo\\.'`,
  )
  const lobbyRows = await client.query(
    `SELECT l.lobby_name AS lobby, l.game,
            (SELECT count(*)::int FROM lobby_members m WHERE m.lobby_id = l.id)
              AS members,
            l.participant_limit AS "limit", l.visibility
     FROM lobbies l
     WHERE l.id = ANY($1::uuid[])
     ORDER BY l.game, l.lobby_name`,
    [state.seededLobbies.map((lobby) => lobby.id)],
  )
  const totalDemoLobbies = await client.query(
    `SELECT count(*)::int AS count FROM lobbies l
     JOIN users u ON u.id = l.host_id
     WHERE u.username ~ '^demo_'`,
  )

  return {
    demoUserCount: Number(demoUserCount.rows[0].count),
    lobbyRows: lobbyRows.rows,
    totalDemoLobbies: Number(totalDemoLobbies.rows[0].count),
    postCount: state.postIds.length,
    commentCount: state.commentIds.length,
    viewer: Boolean(state.viewer),
  }
}

function printSummary(summary) {
  console.log(`Demo users: ${summary.demoUserCount}`)
  console.log(`Seeded lobbies: ${summary.lobbyRows.length}`)
  console.log(`Demo-owned lobbies in database: ${summary.totalDemoLobbies}`)
  console.log(`Forum posts: ${summary.postCount}`)
  console.log(`Forum comments: ${summary.commentCount}`)
  if (summary.viewer) {
    console.log(
      `Viewer fixtures: ${demoViewer.friends.length} friends, ${demoViewer.dmThreads.length} DM threads, 1 invitation`,
    )
  }
  console.table(summary.lobbyRows)
  if (summary.totalDemoLobbies > summary.lobbyRows.length) {
    console.warn(
      'Legacy demo lobbies are still present. Preview and apply `npm run seed:demo -- --reset` once for the exact 18-lobby demo set.',
    )
  }
}

async function main() {
  const config = resolveConfig()
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()

  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', ADVISORY_LOCK)

    const viewer = config.viewerEmail
      ? await loadViewer(client, config.viewerEmail)
      : null
    const demoUserIds = await loadDemoUserIds(client)
    if (viewer && demoUserIds.includes(viewer.id)) {
      throw new Error(
        'DEMO_VIEWER_EMAIL must reference a real account, not a demo fixture.',
      )
    }
    const seedIds = buildSeedIds(viewer?.id ?? null)

    if (RESET && !RESET_CONFIRMED) {
      const preview = await collectResetPreview(
        client,
        demoUserIds,
        seedIds,
        viewer?.id ?? null,
      )
      await client.query('ROLLBACK')
      printResetPreview(preview)
      return
    }

    if (viewer) {
      const missing = []
      if (!(await tableExists(client, 'connections'))) missing.push('connections')
      if (!(await tableExists(client, 'direct_messages'))) {
        missing.push('direct_messages')
      }
      if (missing.length > 0) {
        throw new Error(
          `Viewer fixtures need the ${missing.join(
            ' and ',
          )} table(s). Start the backend once so TypeORM synchronize creates them, or apply the database migrations, then retry.`,
        )
      }
    }

    if (RESET) {
      await applyReset(client, demoUserIds, seedIds, viewer?.id ?? null)
      console.log(
        'Reset applied: removed demo-owned content. Demo user accounts were preserved.',
      )
    }

    await ensureForumChannels(client)
    const { ids, created } = await ensureDemoUsers(
      client,
      config.campusDomain,
    )
    if (viewer && [...ids.values()].includes(viewer.id)) {
      throw new Error(
        'DEMO_VIEWER_EMAIL must reference a real account, not a demo fixture.',
      )
    }
    if (viewer) {
      await ensureViewerProfiles(client, viewer)
    }

    const seededLobbies = await seedLobbies(client, ids)
    const forum = await seedForum(client, ids, viewer)

    let viewerPosts = {
      postIdByKey: new Map(),
      commentIdByPost: new Map(),
    }
    if (viewer) {
      viewerPosts = await seedViewerPosts(client, ids, viewer)
    }

    const postIdByKey = new Map([
      ...forum.postIdByKey,
      ...viewerPosts.postIdByKey,
    ])
    const commentIdByPost = new Map([
      ...forum.commentIdByPost,
      ...viewerPosts.commentIdByPost,
    ])

    if (viewer) {
      await seedViewerComments(
        client,
        postIdByKey,
        commentIdByPost,
        ids,
        viewer,
      )
      await seedViewerLikesFollows(
        client,
        postIdByKey,
        commentIdByPost,
        viewer,
      )
      await seedViewerConnections(client, ids, viewer)
      await seedViewerDms(client, ids, viewer)
      await ensureInvite(client, ids, viewer, seededLobbies)
    }

    const postIds = [...postIdByKey.values()]
    const commentIds = [...commentIdByPost.values()].flatMap((comments) => [
      ...comments.values(),
    ])

    const state = {
      userIds: ids,
      seededLobbies,
      postIds,
      commentIds,
      postIdByKey,
      commentIdByPost,
      viewer,
    }

    const { distribution } = await assertSeed(client, state)
    const summary = await collectSummary(client, state)
    await client.query('COMMIT')

    console.log(
      `Demo seed complete. ${created} new demo user(s) created. ${DEMO_ACCOUNT_NOTE}`,
    )
    console.log(`Distribution: ${JSON.stringify(distribution)}`)
    printSummary(summary)
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
