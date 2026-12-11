require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { join } = require('node:path');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');
const { ValidationPipe } = require('@nestjs/common');
const { JwtModule } = require('@nestjs/jwt');
const { Test } = require('@nestjs/testing');
const { getRepositoryToken } = require('@nestjs/typeorm');
const { DataSource } = require('typeorm');
const { LoginController } = require('../dist/auth/login.controller');
const { LoginService } = require('../dist/auth/login.service');
const { User } = require('../dist/users/user.entity');
const { UsersController } = require('../dist/users/users.controller');
const { UsersService } = require('../dist/users/users.service');
const { Lobby } = require('../dist/lobbies/lobby.entity');
const { LobbyMember } = require('../dist/lobbies/lobby-member.entity');
const { LobbyMessage } = require('../dist/lobbies/lobby-message.entity');
const { DirectMessage } = require('../dist/direct-messages/direct-message.entity');
const { Connection } = require('../dist/connections/connection.entity');
const { ForumPost } = require('../dist/forum/forum-post.entity');
const { ForumComment } = require('../dist/forum/forum-comment.entity');
const { ForumMedia } = require('../dist/forum/forum-media.entity');
const { AddSharedLobbyHistory1792368015000 } = require('../dist/database/migrations/add-shared-lobby-history');
const { AddPlayerFeedback1792368017000 } = require('../dist/database/migrations/1792368017000-add-player-feedback');
const { AddReportModeration1792368027000 } = require('../dist/database/migrations/add-report-moderation');
const { AddModerationActions1792368028000 } = require('../dist/database/migrations/add-moderation-actions');
const { AddModerationNoticeReadAt1792368029000 } = require('../dist/database/migrations/add-moderation-notice-read-at');
const { AddModerationAppeals1792368030000 } = require('../dist/database/migrations/add-moderation-appeals');

test('password-confirmed deletion cleans up only the owner, preserves threads and hands off hosted lobbies', async t => {
  const url = process.env.DATABASE_URL;
  assert.ok(url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname), 'Local test database required');
  const schema = 'test_delete_' + randomUUID().replaceAll('-', '');
  const db = new DataSource({ type: 'postgres', url, schema,
    entities: [join(__dirname, '../dist/**/*.entity.js').replaceAll('\\', '/')], synchronize: false,
    migrations: [AddSharedLobbyHistory1792368015000, AddPlayerFeedback1792368017000,
      AddReportModeration1792368027000, AddModerationActions1792368028000, AddModerationNoticeReadAt1792368029000, AddModerationAppeals1792368030000] });
  await db.initialize();
  let app;
  t.after(async () => {
    try {
      if (app) await app.close();
      await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally { await db.destroy(); }
  });
  await db.query(`CREATE SCHEMA "${schema}"`);
  await db.synchronize();
  await db.runMigrations();
  const repo = entity => db.getRepository(entity);
  const module = await Test.createTestingModule({
    imports: [JwtModule.register({ secret: randomUUID(), signOptions: { expiresIn: '1h' } })],
    controllers: [UsersController, LoginController],
    providers: [UsersService, LoginService, { provide: getRepositoryToken(User), useValue: repo(User) }],
  }).compile();
  app = module.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const api = (path, method, token, body) => fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
  const password = 'Disposable123!';
  const hash = await bcrypt.hash(password, 4);
  const [owner, member, solo] = await repo(User).save(['owner', 'member', 'solo'].map(username => ({
    email: username + '@example.edu', username, eduVerified: true, password: hash,
  })));
  await repo(User).update(owner.id, { steamId: '76561198000000001', bio: 'Private profile', profilePicture: Buffer.from('avatar') });
  const login = user => api('/api/auth/login', 'POST', null, { email: user.email, password });
  const { access_token: token, renewal_token: renewal } = await (await login(owner)).json();
  const remove = (bearer, body = { password }) => api('/users/me', 'DELETE', bearer, body);
  const posts = repo(ForumPost), replies = repo(ForumComment);
  const owned = await posts.save({ author: owner, title: 'Owned thread', content: 'Owned text' });
  const surviving = await posts.save({ author: member, title: 'Other thread', content: 'Other text' });
  const onDeleted = await replies.save({ author: member, post: owned, content: 'Removed with its post' });
  const parent = await replies.save({ author: owner, post: surviving, content: 'Former parent' });
  const child = await replies.save({ author: member, post: surviving, parentReplyId: parent.id, content: 'Retained child' });
  const leaf = await replies.save({ author: owner, post: surviving, content: 'Former leaf' });
  const media = await repo(ForumMedia).save({ ownerId: owner.id, kind: 'image', mimeType: 'image/png',
    byteSize: 1, bytes: Buffer.from([0]), retained: true });
  const [shared, empty] = await repo(Lobby).save([owner, solo].map(host => ({
    host, lobbyName: host.username + ' lobby', details: '', tags: [], visibility: 'public',
  })));
  await repo(LobbyMember).save([{ lobby: shared, user: owner, role: 'host' },
    { lobby: shared, user: member, role: 'member' }, { lobby: empty, user: solo, role: 'host' }]);
  await repo(LobbyMessage).save([{ lobby: shared, sender: owner, content: 'Departing message' }, { lobby: shared, sender: member, content: 'Retained message' }]);
  const pairKey = [owner.id, member.id].sort().join(':');
  await repo(Connection).save({ requesterId: owner.id, recipientId: member.id, pairKey, status: 'accepted' });
  await repo(DirectMessage).save({ senderId: member.id, recipientId: owner.id, pairKey, content: 'Direct message' });
  const historyFor = id => db.query(`SELECT lobby_id FROM "${schema}".shared_lobby_history WHERE user_low=$1 OR user_high=$1`, [id]);
  assert.deepEqual(await historyFor(owner.id), [{ lobby_id: shared.id }]);

  assert.equal((await remove(null)).status, 401);
  assert.equal((await remove(token, {})).status, 400);
  assert.equal((await remove(token, { password, userId: member.id })).status, 400);
  assert.equal((await remove(token, { password: 'Not the password' })).status, 403);
  assert.equal((await api('/users/me', 'GET', token)).status, 200);
  // Simulate a late database failure and verify earlier content and lobby operations roll back.
  await db.query(`CREATE TABLE "${schema}".deletion_hold (user_id uuid REFERENCES "${schema}".users(id))`);
  await db.query(`INSERT INTO "${schema}".deletion_hold VALUES ($1)`, [owner.id]);
  assert.equal((await remove(token)).status, 500);
  assert.equal(await posts.existsBy({ id: owned.id }), true);
  assert.equal((await repo(Lobby).findOneOrFail({ where: { id: shared.id }, relations: { host: true } })).host.id, owner.id);
  await db.query(`DELETE FROM "${schema}".deletion_hold WHERE user_id=$1`, [owner.id]);

  assert.equal((await remove(token)).status, 204);
  assert.equal(await repo(User).existsBy({ id: owner.id }), false);
  assert.equal(await repo(ForumMedia).existsBy({ id: media.id }), false);
  assert.equal(await posts.existsBy({ id: owned.id }), false);
  assert.equal(await replies.existsBy({ id: onDeleted.id }), false);
  assert.equal(await replies.existsBy({ id: leaf.id }), false);
  const tombstone = await replies.findOneOrFail({ where: { id: parent.id }, relations: { author: true } });
  assert.equal(tombstone.author, null);
  assert.ok(tombstone.deletedAt);
  assert.equal(tombstone.content, '');
  assert.equal((await replies.findOneByOrFail({ id: child.id })).content, 'Retained child');
  assert.equal((await repo(Lobby).findOneOrFail({ where: { id: shared.id }, relations: { host: true } })).host.id, member.id);
  assert.equal((await repo(LobbyMember).findOneByOrFail({ user: { id: member.id } })).role, 'host');
  assert.deepEqual((await repo(LobbyMessage).find()).map(m => m.content), ['Retained message']);
  assert.equal(await repo(Connection).count(), 0);
  assert.equal(await repo(DirectMessage).count(), 0);
  assert.deepEqual(await historyFor(owner.id), []);
  assert.equal((await login(owner)).status, 401);
  assert.equal((await api('/api/auth/renew', 'POST', null, { renewal_token: renewal })).status, 401);
  assert.equal((await api('/users/me', 'GET', token)).status, 401);
  assert.equal((await remove(token)).status, 401);
  assert.equal((await login(member)).status, 200);
  const { access_token: soloToken } = await (await login(solo)).json();
  assert.equal((await remove(soloToken)).status, 204);
  assert.equal(await repo(Lobby).existsBy({ id: empty.id }), false);

  await t.test('a host and the next member can delete their accounts concurrently', async () => {
    const [host, next] = await repo(User).save(['host', 'next'].map(username => ({
      email: username + '@example.edu', username, eduVerified: true, password: hash,
    })));
    const lobby = await repo(Lobby).save({ host, lobbyName: 'Concurrent departures', details: '', tags: [], visibility: 'public' });
    await repo(LobbyMember).save([
      { lobby, user: host, role: 'host' }, { lobby, user: next, role: 'member' },
    ]);
    const tokens = await Promise.all([host, next].map(async user => (await (await login(user)).json()).access_token));
    const responses = await Promise.all(tokens.map(bearer => remove(bearer)));
    assert.deepEqual(responses.map(response => response.status), [204, 204]);
    assert.equal(await repo(Lobby).existsBy({ id: lobby.id }), false);
  });
});
