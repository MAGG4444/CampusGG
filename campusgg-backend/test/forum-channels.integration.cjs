require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DataSource } = require('typeorm');
const { Test } = require('@nestjs/testing');
const { getRepositoryToken } = require('@nestjs/typeorm');
const { JwtModule, JwtService } = require('@nestjs/jwt');
const { ValidationPipe } = require('@nestjs/common');
const { io } = require('socket.io-client');
const load = (path, name) => require(`../dist/${path}`)[name];
const User = load('users/user.entity', 'User');
const Post = load('forum/forum-post.entity', 'ForumPost');
const Media = load('forum/forum-media.entity', 'ForumMedia');
const MediaService = load('forum/forum-media.service', 'ForumMediaService');
const MediaController = load('forum/forum-media.controller', 'ForumMediaController');
const CompositionMigration = load('database/migrations/add-forum-post-composition', 'AddForumPostComposition1792368024000');
const Like = load('forum/forum-post-like.entity', 'ForumPostLike');
const Comment = load('forum/forum-comment.entity', 'ForumComment');
const Channel = load('forum/forum-channel.entity', 'ForumChannel');
const Follow = load('forum/forum-channel-follow.entity', 'ForumChannelFollow');
const PostFollow = load('forum/forum-post-follow.entity', 'ForumPostFollow');
const Notification = load('forum/forum-notification.entity', 'ForumNotification');
const NotificationEvents = load('direct-messages/direct-message-events', 'DirectMessageEvents');
const DirectMessagesGateway = load('direct-messages/direct-messages.gateway', 'DirectMessagesGateway');
const PresenceService = load('presence/presence.service', 'PresenceService');
const ForumNotificationsService = load('forum/forum-notifications.service', 'ForumNotificationsService');
const ForumNotificationsController = load('forum/forum-notifications.controller', 'ForumNotificationsController');
const PostFollowMigration = load('database/migrations/add-forum-post-follows', 'AddForumPostFollows1792368009000');
const FollowMigration = load('database/migrations/add-forum-channel-follows', 'AddForumChannelFollows1792368007000');
const Migration = load('database/migrations/add-forum-channels', 'AddForumChannels1792368006000');
const RankIndexes = load('database/migrations/add-forum-ranking-indexes', 'AddForumRankingIndexes1792368008000');

test('persistent channels filter historical posts and paginate deterministically', async t => {
  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL is required');
  const schema = `test_channels_${randomUUID().replaceAll('-', '')}`;
  const entities = [User, Post, Like, Comment, Channel, Follow, PostFollow, Notification, Media];
  const db = new DataSource({ type: 'postgres', url: process.env.DATABASE_URL, schema, entities, synchronize: false });
  await db.initialize();
  let app;
  t.after(async () => { if (app) await app.close(); await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); await db.destroy(); });
  await db.query(`CREATE SCHEMA "${schema}"`);
  await db.synchronize();
  await db.query(`DROP TABLE "${schema}"."forum_post_follows"`);
  // Exercise the migration against a schema with existing posts and no channel table.
  await db.query(`DROP TABLE "${schema}"."forum_channel_follows"`);
  await db.query(`DROP TABLE "${schema}"."forum_channels"`);
  const user = await db.getRepository(User).save({ email: 'channels@example.edu', username: 'channeluser', displayName: 'Player', eduVerified: true, password: 'hash' });
  const saved = await db.getRepository(Post).save(['CS2', ' Counter-Strike 2 ', null, 'Unknown game'].map((game, i) => ({ author: user, title: `Post ${i}`, content: 'Content', game, createdAt: new Date('2026-01-01T00:00:00Z') })));
  const runner = db.createQueryRunner();
  await db.query(`ALTER TABLE "${schema}".forum_posts DROP COLUMN media,
    DROP COLUMN link_url, DROP COLUMN content_format, DROP COLUMN tags`);
  await new CompositionMigration().up(runner);
  await new CompositionMigration().up(runner);
  const migratedPost = await db.getRepository(Post).findOneByOrFail({ id: saved[0].id });
  assert.equal(migratedPost.content, 'Content');
  assert.equal(migratedPost.contentFormat, 'plain');
  assert.equal(migratedPost.linkUrl, null);
  assert.deepEqual(migratedPost.tags, []);
  assert.deepEqual(migratedPost.media, []);
  await new PostFollowMigration().up(runner);
  await new PostFollowMigration().up(runner);
  const migration = new Migration();
  await migration.up(runner);
  const firstCatalog = await db.getRepository(Channel).find({ order: { id: 'ASC' } });
  await migration.up(runner);
  assert.deepEqual(await db.getRepository(Channel).find({ order: { id: 'ASC' } }), firstCatalog);
  assert.deepEqual((await db.getRepository(Post).find({ order: { title: 'ASC' } })).map(post => post.game), ['CS2', ' Counter-Strike 2 ', null, 'Unknown game']);
  assert.equal(new Set(firstCatalog.map(channel => channel.slug)).size, firstCatalog.length);
  const aliases = firstCatalog.flatMap(channel => channel.aliases);
  assert.equal(new Set(aliases).size, aliases.length);
  await assert.rejects(migration.down(), /cannot be reverted safely/);
  await new FollowMigration().up(runner);
  const Replacement = load('database/migrations/replace-it-takes-two-channel', 'ReplaceItTakesTwoChannel1792368018000');
  const replacement = new Replacement();
  await replacement.up(runner);
  await replacement.down(runner);
  assert.deepEqual(await db.getRepository(Channel).find({ order: { id: 'ASC' } }), firstCatalog);
  await replacement.up(runner);
  const DotaMigration = load('database/migrations/rename-dota-channel', 'RenameDotaChannel1792368019000');
  await new DotaMigration().up(runner);
  await new RankIndexes().up(runner);
  await new RankIndexes().up(runner);
  // Development schema synchronization must not remove migration-owned indexes.
  await db.synchronize();
  const indexes = await db.query("SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND indexname IN ('IDX_forum_comments_post', 'IDX_forum_posts_rank_date')", [schema]);
  assert.deepEqual(indexes.map(row => row.indexname).sort(), ['IDX_forum_comments_post', 'IDX_forum_posts_rank_date']);
  await runner.release();
  const module = await Test.createTestingModule({
    imports: [JwtModule.register({ secret: 'integration-test-secret' })],
    controllers: [load('forum/forum-like-status.controller', 'ForumLikeStatusController'), load('forum/forum.controller', 'ForumController'), load('forum/forum-channels.controller', 'ForumChannelsController'), load('forum/forum-follows.controller', 'ForumFollowsController'), load('forum/forum-ranking.controller', 'ForumRankingController'), load('forum/forum-post-follows.controller', 'ForumPostFollowsController'), ForumNotificationsController, MediaController],
    providers: [load('forum/forum.service', 'ForumService'), load('forum/forum-channels.service', 'ForumChannelsService'), load('forum/forum-follows.service', 'ForumFollowsService'), load('forum/forum-ranking.service', 'ForumRankingService'), load('forum/forum-post-follows.service', 'ForumPostFollowsService'),
      NotificationEvents, ForumNotificationsService, DirectMessagesGateway, MediaService,
      { provide: PresenceService, useValue: { attach() {}, detach() {} } },
      ...entities.map(entity => ({ provide: getRepositoryToken(entity), useValue: db.getRepository(entity) }))],
  }).compile();
  app = module.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  await db.getRepository(Comment).save({ post: saved[0], author: user, content: 'Reply' });
  const get = async path => { const r = await fetch((await app.getUrl()) + path); return { status: r.status, body: await r.json() }; };
  const allSearch = await get('/forum/feed/all?search=post%200&sort=new&limit=1');
  assert.equal(allSearch.status, 200);
  assert.equal(allSearch.body.total, 1);
  assert.equal(allSearch.body.posts[0].id, saved[0].id);
  const detail = await get('/forum/posts/' + saved[0].id);
  assert.equal(detail.status, 200);
  assert.equal(allSearch.body.posts[0].createdAt, detail.body.createdAt);
  const chicago = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', dateStyle: 'short', timeStyle: 'medium',
  });
  assert.equal(chicago.format(new Date(allSearch.body.posts[0].createdAt)), chicago.format(saved[0].createdAt));
  assert.equal(allSearch.body.posts[0].replyCount, 1);
  assert.equal(allSearch.body.posts[0].likeCount, 0);
  assert.equal((await get('/forum/feed/all?search=nonexistent')).body.total, 0);
  assert.equal((await get('/forum/feed/all?sort=replies')).body.posts[0].id, saved[0].id);
  assert.equal((await get('/forum/feed/all?sort=invalid')).status, 400);
  const filtered = await get('/forum/feed/all?channel=counter-strike-2&sort=new');
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.total, 2);
  assert.equal((await get('/forum/feed/all?channel=missing')).status, 404);
  const channels = await get('/forum/channels');
  assert.equal(channels.status, 200);
  assert.ok(!channels.body.some(channel => channel.slug === 'it-takes-two'));
  assert.equal(channels.body.find(channel => channel.slug === 'stardew-valley').category, 'Farming Sim');
  assert.equal(channels.body.find(channel => channel.slug === 'counter-strike-2').category, 'FPS');
  assert.equal(channels.body.find(channel => channel.slug === 'minecraft').category, 'Sandbox');
  assert.ok(channels.body.every(channel => channel.followerCount === 0));
  assert.equal((await get('/forum/channels/COUNTER-STRIKE-2')).body.name, 'CS2');
  assert.equal((await get('/forum/channels/not-a-game')).status, 404);
  assert.equal((await get('/forum/channels/not-a-game/posts')).status, 404);
  const first = (await get('/forum/channels/counter-strike-2/posts?limit=1&page=1')).body;
  const second = (await get('/forum/channels/counter-strike-2/posts?limit=1&page=2')).body;
  assert.equal(first.total, 2); assert.equal(second.total, 2);
  assert.equal(first.limit, 1); assert.equal(second.page, 2);
  assert.notEqual(first.posts[0].id, second.posts[0].id);
  assert.ok(first.posts[0].id > second.posts[0].id);
  assert.equal([...first.posts, ...second.posts].find(post => post.id === saved[0].id).replyCount, 1);
  const home = (await get('/forum/posts')).body;
  assert.equal(home.total, 4);
  assert.ok(home.posts.some(post => post.id === saved[2].id && post.game === null));
  assert.ok(home.posts.some(post => post.id === saved[3].id));
  const token = module.get(JwtService).sign({ sub: user.id });
  const postPath = '/forum/posts/' + saved[0].id;
  const vote = async (path, method) => {
    const response = await fetch((await app.getUrl()) + postPath + path, {
      method, headers: { Authorization: `Bearer ${token}` },
    });
    assert.ok(response.ok);
    return response.json();
  };
  await vote('/like', 'POST');
  for (let attempt = 0; attempt < 2; attempt++) {
    const counts = await vote('/dislike', 'POST');
    assert.equal(counts.likeCount, 0);
    assert.equal(counts.dislikeCount, 1);
  }
  assert.equal((await get(postPath)).body.dislikeCount, 1);
  assert.deepEqual(await vote('/likes/me', 'GET'), { postId: saved[0].id, liked: false, disliked: true });
  assert.equal((await vote('/dislike', 'DELETE')).dislikeCount, 0);
  await vote('/dislike', 'POST');
  assert.equal((await vote('/like', 'POST')).dislikeCount, 0);
  assert.equal((await vote('/like', 'DELETE')).likeCount, 0);
  const create = async (body, authenticated = true) => {
    const response = await fetch((await app.getUrl()) + '/forum/posts', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(authenticated ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  const input = { title: 'New channel post', content: 'Hello' };
  assert.equal((await create({ ...input, channelSlug: 'valorant' }, false)).status, 401);
  assert.equal((await create(input)).status, 400);
  assert.equal((await create({ ...input, channelSlug: 'missing' })).status, 400);
  assert.equal((await create({ ...input, game: 'unknown game' })).status, 400);
  assert.equal((await create({ ...input, channelSlug: 'valorant', game: 'CS2' })).status, 400);
  const created = await create({ ...input, channelSlug: 'valorant' });
  assert.equal(created.status, 201); assert.equal(created.body.game, 'Valorant');
  assert.ok((await get('/forum/channels/valorant/posts')).body.posts.some(post => post.id === created.body.id));
  const legacy = await create({ ...input, game: ' Counter-Strike 2 ' });
  assert.equal(legacy.status, 201); assert.equal(legacy.body.game, 'CS2');
  const user2 = await db.getRepository(User).save({ email: 'other@example.edu', username: 'otherplayer', displayName: 'Other', eduVerified: true, password: 'hash' });
  const token2 = module.get(JwtService).sign({ sub: user2.id });
  const call = async (path, method = 'GET', auth = token) => {
    const response = await fetch((await app.getUrl()) + path, { method, headers: auth ? { Authorization: `Bearer ${auth}` } : {} });
    return { status: response.status, body: await response.json() };
  };
  assert.equal((await call(`/forum/posts/${saved[0].id}/follow`, 'POST', null)).status, 401);
  assert.equal((await call(`/forum/post-follows?ids=${saved[0].id}`, 'GET', null)).status, 401);
  assert.equal((await call(`/forum/post-follows?ids=${saved[0].id}`, 'GET', 'invalid-token')).status, 401);
  assert.equal((await call('/forum/channels/counter-strike-2/following/posts', 'GET', null)).status, 401);
  assert.equal((await call('/forum/posts/not-a-uuid/follow', 'POST')).status, 400);
  assert.equal((await call(`/forum/posts/${randomUUID()}/follow`, 'POST')).status, 404);
  const postFollowResults = await Promise.all(Array.from({ length: 4 }, () => call(`/forum/posts/${saved[0].id}/follow`, 'POST')));
  assert.ok(postFollowResults.every(result => result.status === 201 && result.body.following));
  assert.equal(await db.getRepository(PostFollow).countBy({ userId: user.id, postId: saved[0].id }), 1);
  await call(`/forum/posts/${saved[1].id}/follow`, 'POST');
  await call(`/forum/posts/${created.body.id}/follow`, 'POST', token2);
  assert.deepEqual((await call(`/forum/post-follows?ids=${saved[0].id},${saved[1].id}`)).body.followedIds.sort(), [saved[0].id, saved[1].id].sort());
  assert.equal((await call('/forum/channels/counter-strike-2/following/posts', 'GET', token2)).body.total, 0);
  const followed1 = (await call('/forum/channels/counter-strike-2/following/posts?sort=new&limit=1&page=1')).body;
  const followed2 = (await call('/forum/channels/counter-strike-2/following/posts?sort=new&limit=1&page=2')).body;
  assert.equal(followed1.total, 2); assert.notEqual(followed1.posts[0].id, followed2.posts[0].id);
  assert.equal((await call('/forum/channels/counter-strike-2/following/posts?search=Post%200')).body.total, 1);
  await call(`/forum/posts/${saved[0].id}/follow`, 'POST', token2);
  const rankedChannel = (await get('/forum/channels/counter-strike-2/posts?sort=followed&limit=100')).body;
  assert.equal(rankedChannel.posts[0].id, saved[0].id);
  assert.equal(rankedChannel.posts[1].id, saved[1].id);
  assert.ok(rankedChannel.posts.some(post => post.id === legacy.body.id));
  const rankedGlobal = (await get('/forum/feed/all?sort=followed&limit=1&page=1')).body;
  assert.equal(rankedGlobal.posts[0].id, saved[0].id);
  const rankPage1 = (await call('/forum/channels/counter-strike-2/following/posts?sort=followed&limit=1&page=1')).body;
  const rankPage2 = (await call('/forum/channels/counter-strike-2/following/posts?sort=followed&limit=1&page=2')).body;
  assert.equal(rankPage1.posts[0].id, saved[0].id); assert.equal(rankPage2.posts[0].id, saved[1].id);
  assert.equal((await call('/forum/channels/valorant/following/posts?sort=followed', 'GET', token2)).body.total, 1);
  await call(`/forum/posts/${saved[0].id}/follow`, 'DELETE', token2);
  const tied = (await call('/forum/channels/counter-strike-2/following/posts?sort=followed')).body.posts;
  assert.ok(tied[0].id > tied[1].id);
  assert.equal((await get('/forum/channels/counter-strike-2/posts?search=Post%200&limit=1')).body.total, 1);
  assert.equal((await call(`/forum/posts/${saved[0].id}/follow`, 'DELETE')).body.following, false);
  assert.equal((await call('/forum/channels/counter-strike-2/following/posts')).body.total, 1);
  assert.equal((await call('/forum/channels/valorant/follow', 'POST', null)).status, 401);
  assert.equal((await call('/forum/channels/missing/follow', 'POST')).status, 404);
  const simultaneous = await Promise.all(Array.from({ length: 4 }, () => call('/forum/channels/counter-strike-2/follow', 'POST')));
  assert.ok(simultaneous.every(result => result.status === 201 && result.body.following));
  assert.equal(await db.getRepository(Follow).countBy({ userId: user.id }), 1);
  assert.equal((await call('/forum/channels/counter-strike-2/follow')).body.following, true);
  assert.equal((await call('/forum/me/channels', 'GET', token2)).body.length, 0);
  assert.equal((await call('/forum/channels/valorant/follow', 'POST')).body.following, true);
  assert.equal((await get('/forum/channels')).body.find(channel => channel.slug === 'valorant').followerCount, 1);
  assert.equal((await call('/forum/channels/valorant/follow', 'POST', token2)).body.following, true);
  assert.equal((await get('/forum/channels')).body.find(channel => channel.slug === 'valorant').followerCount, 2);
  assert.equal((await call('/forum/channels/valorant/follow', 'DELETE', token2)).body.following, false);
  const feed = (await call('/forum/me/following/posts?limit=100')).body;
  assert.equal(feed.total, 4);
  assert.ok(feed.posts.some(post => post.id === saved[0].id));
  assert.ok(feed.posts.some(post => post.id === saved[1].id));
  assert.ok(feed.posts.every(post => post.game && post.game !== 'Unknown game'));
  const page1 = (await call('/forum/me/following/posts?page=1&limit=1')).body;
  const page2 = (await call('/forum/me/following/posts?page=2&limit=1')).body;
  assert.equal(page1.total, 4); assert.notEqual(page1.posts[0].id, page2.posts[0].id);
  assert.equal((await call('/forum/me/following/posts', 'GET', token2)).body.total, 0);
  assert.equal((await call('/forum/channels/valorant/follow', 'DELETE')).body.following, false);
  assert.equal((await get('/forum/channels')).body.find(channel => channel.slug === 'valorant').followerCount, 0);
  assert.equal((await call('/forum/channels/valorant/follow', 'DELETE')).body.following, false);
  assert.equal((await call('/forum/me/channels')).body.length, 1);
  assert.equal((await call('/forum/channels/missing/follow', 'DELETE')).status, 404);
  assert.equal((await call('/forum/feed/for-you', 'GET', null)).status, 401);
  assert.equal((await call('/forum/feed/popular?sort=invalid')).status, 400);
  assert.equal((await call('/forum/feed/popular?sort=top&window=invalid')).status, 400);
  assert.equal((await call('/forum/feed/popular?limit=101')).status, 400);
  const popular = await call('/forum/feed/popular?sort=new&limit=100');
  assert.equal(popular.status, 200);
  assert.ok(popular.body.posts.every(post => post.game && post.game !== 'Unknown game'));
  for (const sort of ['new', 'hot', 'top']) {
    const result = await call(`/forum/feed/popular?sort=${sort}&window=all`);
    assert.equal(result.status, 200);
    assert.equal((await call(`/forum/channels/counter-strike-2/posts?sort=${sort}`)).status, 200);
  }
  for (const window of ['today', 'week', 'month', 'all']) assert.equal((await call(`/forum/feed/popular?sort=top&window=${window}`)).status, 200);
  const personal = await call('/forum/feed/for-you?limit=100');
  assert.equal(personal.status, 200);
  assert.ok(personal.body.posts.some(post => post.id === created.body.id));
  assert.ok(personal.body.posts.some(post => post.id === saved[2].id));
  assert.equal((await call('/forum/feed/for-you', 'GET', token2)).status, 200);
  const p1 = (await call('/forum/feed/for-you?limit=1&page=1')).body;
  const p2 = (await call('/forum/feed/for-you?limit=1&page=2')).body;
  assert.notEqual(p1.posts[0].id, p2.posts[0].id);
  const now = Date.now();
  const sameTime = new Date(now - 60000);
  const [csNew, valorantNew, oldPopular] = await db.getRepository(Post).save([
    { author: user, title: 'CS recent', content: 'text', game: 'CS2', createdAt: sameTime },
    { author: user, title: 'Valorant recent', content: 'text', game: 'Valorant', createdAt: sameTime },
    { author: user, title: 'Old popular', content: 'text', game: 'CS2', createdAt: new Date(now - 45 * 86400000) },
  ]);
  await db.getRepository(Comment).save(Array.from({ length: 6 }, (_, index) => ({ post: oldPopular, author: user, content: `reply ${index}` })));
  const byId = (list, id) => list.findIndex(post => post.id === id);
  const aliceRank = (await call('/forum/feed/for-you?limit=100')).body.posts;
  assert.ok(byId(aliceRank, csNew.id) < byId(aliceRank, valorantNew.id));
  assert.ok(byId(aliceRank, valorantNew.id) >= 0);
  assert.equal((await call('/forum/channels/valorant/follow', 'POST', token2)).status, 201);
  const bobRank = (await call('/forum/feed/for-you?limit=100', 'GET', token2)).body.posts;
  assert.ok(byId(bobRank, valorantNew.id) < byId(bobRank, csNew.id));
  const hot = (await call('/forum/feed/popular?sort=hot&limit=100')).body.posts;
  const top = (await call('/forum/feed/popular?sort=top&window=all&limit=100')).body.posts;
  assert.ok(byId(hot, csNew.id) < byId(hot, oldPopular.id));
  assert.ok(byId(top, oldPopular.id) < byId(top, csNew.id));
  const recentTop = (await call('/forum/feed/popular?sort=top&window=month&limit=100')).body.posts;
  assert.equal(byId(recentTop, oldPopular.id), -1);
  const channelTop = (await call('/forum/channels/counter-strike-2/posts?sort=top&limit=100')).body.posts;
  assert.ok(byId(channelTop, oldPopular.id) >= 0);
  assert.equal(byId(channelTop, valorantNew.id), -1);
  const mutation = await create({ title: 'Refresh integration post', content: 'Initial content', channelSlug: 'valorant' });
  assert.equal(mutation.status, 201);
  assert.ok((await get('/forum/feed/all?search=Refresh%20integration')).body.posts.some(post => post.id === mutation.body.id));
  const edit = await fetch((await app.getUrl()) + `/forum/posts/${mutation.body.id}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Updated refresh title' }) });
  assert.equal(edit.status, 200);
  assert.ok((await get('/forum/channels/valorant/posts?search=Updated%20refresh')).body.posts.some(post => post.id === mutation.body.id));
  assert.equal((await call(`/forum/posts/${mutation.body.id}`, 'DELETE')).status, 200);
  assert.equal((await get('/forum/feed/all?search=Updated%20refresh')).body.total, 0);
  const dotaPost = await create({ ...input, game: 'Dota' });
  assert.equal(dotaPost.status, 201);
  assert.equal(dotaPost.body.game, 'Dota 2');
  assert.ok((await get('/forum/channels/dota/posts')).body.posts.some(post => post.id === dotaPost.body.id));
  const farmPost = await create({ ...input, channelSlug: 'stardew-valley' });
  assert.equal(farmPost.status, 201);
  assert.equal(farmPost.body.game, 'Stardew Valley');
  assert.ok((await get('/forum/channels/stardew-valley/posts')).body.posts.some(post => post.id === farmPost.body.id));

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0u0AAAAASUVORK5CYII=', 'base64');
  await t.test('expires abandoned selections across accounts and keeps saved draft media', async () => {
    const service = module.get(MediaService);
    const media = db.getRepository(Media);
    const saved = await service.upload(user.id, png);
    const abandoned = await service.upload(user.id, png);
    const old = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    await media.update({ ownerId: user.id }, { createdAt: old });
    await service.retain(saved.id, user.id);
    const recent = await service.upload(user2.id, png);
    assert.equal(await media.countBy({ id: abandoned.id }), 0);
    assert.equal(await media.countBy({ id: saved.id }), 1);
    await service.discard(saved.id, user2.id);
    assert.equal(await media.countBy({ id: saved.id }), 1);
    await service.discard(saved.id, user.id);
    await service.discard(recent.id, user2.id);
    assert.equal(await media.count(), 0);
  });

  await t.test('publishes a composition and keeps its attachments private until publication', async () => {
    const baseUrl = await app.getUrl();
    const file = new FormData();
    file.append('file', new Blob([png], { type: 'image/png' }), 'round.png');
    const uploaded = await fetch(baseUrl + '/forum/media', {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: file,
    });
    assert.equal(uploaded.status, 201);
    const { id, kind } = await uploaded.json();
    const mediaPath = baseUrl + '/forum/media/' + id;
    assert.equal((await fetch(mediaPath)).status, 404);
    assert.equal((await fetch(mediaPath + '/preview')).status, 401);
    const preview = await fetch(mediaPath + '/preview', { headers: { Authorization: `Bearer ${token}` } });
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), png);
    const retained = await fetch(mediaPath + '/retain', { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } });
    assert.equal(retained.status, 204);
    assert.equal((await fetch(mediaPath)).status, 404);
    const post = {
      title: 'Round highlights', channelSlug: 'valorant', tags: [' Ranked '],
      contentFormat: 'markdown', media: [{ id, kind }], linkUrl: 'https://example.org/round',
    };
    const unauthorized = await fetch(baseUrl + '/forum/posts', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token2}` },
      body: JSON.stringify(post),
    });
    assert.equal(unauthorized.status, 400);
    assert.equal((await create({ ...post, media: [{ id, kind: 'video' }] })).status, 400);
    const published = await create(post);
    assert.equal(published.status, 201);
    const postPath = '/forum/posts/' + published.body.id;
    const detail = (await get(postPath)).body;
    const ranked = (await get('/forum/feed/all?search=Round%20highlights')).body.posts[0];
    for (const result of [published.body, detail, ranked]) {
      assert.equal(result.hasImage, true);
      assert.equal(result.contentFormat, 'markdown');
      assert.equal(result.content, '');
      assert.equal(result.linkUrl, post.linkUrl);
      assert.deepEqual(result.tags, ['Ranked']);
      assert.deepEqual(result.media, [{ id, kind: 'image' }]);
    }
    assert.deepEqual(Buffer.from(await (await fetch(mediaPath)).arrayBuffer()), png);
    const range = await fetch(mediaPath, { headers: { Range: 'bytes=0-7' } });
    assert.equal(range.status, 206);
    assert.equal(range.headers.get('Content-Range'), `bytes 0-7/${png.length}`);
    assert.deepEqual(Buffer.from(await range.arrayBuffer()), png.subarray(0, 8));
    const patch = data => fetch(baseUrl + postPath, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    });
    assert.equal((await patch({ linkUrl: null, media: [] })).status, 400);
    const source = '    code sample\n\n**Well played**  \nNext round.\n';
    const formatted = await patch({ content: source });
    assert.equal(formatted.status, 200);
    const editedBody = await formatted.json();
    assert.deepEqual(editedBody.media, [{ id, kind: 'image' }]);
    assert.equal(editedBody.content, source);
    const secondPost = await create({ ...post, title: 'Another angle', content: source });
    assert.equal(secondPost.status, 201);
    assert.equal(secondPost.body.content, source);
    assert.equal((await patch({ media: [] })).status, 200);
    assert.equal((await fetch(mediaPath)).status, 200);
    assert.equal((await call(postPath, 'DELETE')).status, 200);
    assert.equal((await call('/forum/posts/' + secondPost.body.id, 'DELETE')).status, 200);
    assert.equal(await db.getRepository(Media).countBy({ id }), 0);
    assert.equal((await fetch(mediaPath)).status, 404);
  });

  await t.test('adds a private upload inside an existing post and removes it independently of its gallery', async () => {
    const service = module.get(MediaService);
    const gallery = await service.upload(user.id, png);
    const inline = { ...await service.upload(user.id, png), placement: 'body' };
    const other = { ...await service.upload(user2.id, png), placement: 'body' };
    const baseUrl = await app.getUrl();
    const bodyWith = ({ id }) => 'Before the round.\n\n![Map overview](/forum/media/' + id + ')\n\nAfter the round.';
    const post = await create({
      title: 'Map review', channelSlug: 'valorant', content: 'Round review', media: [gallery],
    });
    assert.equal(post.status, 201);
    const path = '/forum/posts/' + post.body.id;
    const patch = changes => fetch(baseUrl + path, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(changes),
    });
    const inlineUrl = baseUrl + '/forum/media/' + inline.id;
    assert.equal((await fetch(inlineUrl)).status, 404);
    assert.equal((await patch({ content: bodyWith(inline), media: [gallery, inline] })).status, 400);
    assert.equal((await patch({ contentFormat: 'markdown', content: bodyWith(other), media: [gallery, other] })).status, 400);
    assert.equal((await patch({ contentFormat: 'markdown', content: bodyWith(inline), media: [{ ...inline, kind: 'video' }] })).status, 400);
    assert.equal((await get(path)).body.content, 'Round review');
    assert.equal((await fetch(baseUrl + '/forum/media/' + other.id)).status, 404);
    const edited = await patch({ contentFormat: 'markdown', content: bodyWith(inline), media: [gallery, inline] });
    assert.equal(edited.status, 200);
    assert.deepEqual((await edited.json()).media, [gallery, inline]);
    assert.deepEqual(Buffer.from(await (await fetch(inlineUrl)).arrayBuffer()), png);
    assert.equal((await patch({ title: 'Reviewed map' })).status, 200);
    const reopened = (await get(path)).body;
    assert.equal(reopened.content, bodyWith(inline));
    assert.deepEqual(reopened.media, [gallery, inline]);
    assert.equal((await patch({ contentFormat: 'plain' })).status, 400);
    const removed = await patch({ content: 'Round review', media: [gallery] });
    assert.equal(removed.status, 200);
    const updated = await removed.json();
    assert.deepEqual(updated.media, [gallery]);
    assert.equal(updated.hasImage, true);
    assert.equal((await fetch(inlineUrl)).status, 404);
    assert.equal((await call(path, 'DELETE')).status, 200);
    await service.discard(other.id, user2.id);
  });

  await t.test('published single images and multipart uploads use the editable gallery and original image URL', async () => {
    const baseUrl = await app.getUrl();
    const existing = await db.getRepository(Post).save({
      author: user, game: 'Valorant', title: 'Existing image post', content: 'Original body', image: png, hasImage: true,
    });
    const Backfill = load('database/migrations/migrate-post-images-to-media', 'MigratePostImagesToMedia1792368025000');
    const migrationRunner = db.createQueryRunner();
    try {
      await new Backfill().up(migrationRunner);
      await new Backfill().up(migrationRunner);
    } finally {
      await migrationRunner.release();
    }
    const migrated = (await get('/forum/posts/' + existing.id)).body;
    const pixels = Buffer.alloc(12);
    pixels.writeUInt32BE(1, 0);
    pixels.writeUInt32BE(1, 4);
    pixels.set([100, 80, 60, 255], 8);
    const upload = new FormData();
    upload.append('title', 'Multipart image post');
    upload.append('channelSlug', 'valorant');
    upload.append('image', new Blob([pixels]), 'pixels.rgba');
    const multipart = await fetch(baseUrl + '/forum/posts', {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: upload,
    });
    assert.equal(multipart.status, 201);
    const createdImage = await multipart.json();
    for (const post of [migrated, createdImage]) {
      assert.equal(post.hasImage, true);
      assert.equal(post.media.length, 1);
      const [image] = post.media;
      assert.equal(image.kind, 'image');
      const oldPath = baseUrl + '/forum/posts/' + post.id + '/image';
      const currentPath = baseUrl + '/forum/media/' + image.id;
      const legacyRead = await fetch(oldPath);
      assert.equal(legacyRead.headers.get('content-type'), 'image/png');
      const bytes = Buffer.from(await legacyRead.arrayBuffer());
      assert.deepEqual(bytes, Buffer.from(await (await fetch(currentPath)).arrayBuffer()));
      if (post.id === existing.id) assert.deepEqual(bytes, png);
      const patch = auth => fetch(baseUrl + '/forum/posts/' + post.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth}` },
        body: JSON.stringify({ media: [], content: 'Updated body' }),
      });
      assert.equal((await patch(token2)).status, 403);
      const removal = await patch(token);
      assert.equal(removal.status, 200);
      assert.equal((await removal.json()).hasImage, false);
      assert.equal((await fetch(oldPath)).status, 404);
      assert.equal((await fetch(currentPath)).status, 404);
    }
  });

  await t.test('a new post like refreshes the author’s inbox through the private socket', async realtime => {
    const jwt = module.get(JwtService);
    const namespace = (await app.getUrl()) + '/direct-messages';
    const event = 'forum-notifications:changed';
    const sockets = [user, user2].map(profile => io(namespace, {
      auth: { token: jwt.sign({ sub: profile.id }, { expiresIn: '1h' }) },
      autoConnect: false, reconnection: false, forceNew: true,
    }));
    realtime.after(() => sockets.forEach(socket => socket.disconnect()));
    function wait(socket, name) {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Missing socket event: ' + name)), 2500);
        socket.once(name, payload => { clearTimeout(timeout); resolve(payload); });
      });
    }
    await Promise.all(sockets.map(socket => {
      const ready = wait(socket, 'direct-messages:ready');
      socket.connect();
      return ready;
    }));
    const inboxPath = '/forum/notifications?category=likes';
    const before = (await call(inboxPath)).body;
    const senderBefore = (await call(inboxPath, 'GET', token2)).body.unreadCount;
    assert.ok(!before.items.some(item => item.postId === farmPost.body.id));
    let senderNotices = 0;
    sockets[1].on(event, () => { senderNotices++; });
    const emissions = [];
    const stop = module.get(NotificationEvents).subscribe((users, name) => {
      if (name === event) emissions.push(users);
    });
    realtime.after(stop);
    const authorInboxUpdated = wait(sockets[0], event).then(async id => ({
      id,
      updated: await call(inboxPath),
      detail: await call(`/forum/notifications/${id}`),
    }));
    const [, { id, updated, detail }] = await Promise.all([
      call(`/forum/posts/${farmPost.body.id}/like`, 'POST', token2).then(response => assert.equal(response.status, 201)),
      authorInboxUpdated,
    ]);
    assert.equal(updated.body.unreadCount, before.unreadCount + 1);
    assert.equal(updated.body.items[0].postId, farmPost.body.id);
    assert.equal(updated.body.items[0].actorName, user2.displayName);
    assert.equal(id, updated.body.items[0].id);
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.body, updated.body.items[0]);
    assert.equal((await call(`/forum/notifications/${id}`, 'GET', token2)).status, 404);
    assert.equal((await call(`/forum/posts/${farmPost.body.id}/like`, 'POST', token2)).status, 201);
    assert.deepEqual(emissions, [[user.id]]);
    assert.equal(senderNotices, 0);
    assert.equal((await call(inboxPath, 'GET', token2)).body.unreadCount, senderBefore);
  });
});
