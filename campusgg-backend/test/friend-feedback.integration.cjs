require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Test } = require('@nestjs/testing');
const { JwtModule, JwtService } = require('@nestjs/jwt');
const { getRepositoryToken } = require('@nestjs/typeorm');
const { ValidationPipe } = require('@nestjs/common');
const { DataSource } = require('typeorm');
const { User } = require('../dist/users/user.entity');
const { DirectMessage } = require('../dist/direct-messages/direct-message.entity');
const { DirectMessagesService } = require('../dist/direct-messages/direct-messages.service');
const { DirectMessagesController } = require('../dist/direct-messages/direct-messages.controller');
const { Connection } = require('../dist/connections/connection.entity');
const { ConnectionsService } = require('../dist/connections/connections.service');
const { ConnectionsController } = require('../dist/connections/connections.controller');
const { SteamService } = require('../dist/steam/steam.service');
const { AddPlayerFeedback1792368017000 } = require('../dist/database/migrations/1792368017000-add-player-feedback');

test('friend feedback and permanent pair-scoped history removal', async t => {
  const url = process.env.DATABASE_URL;
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname));
  const schema = 'test_friends_' + randomUUID().replaceAll('-', '');
  const db = new DataSource({ type: 'postgres', url, schema, entities: [User, Connection, DirectMessage], migrations: [AddPlayerFeedback1792368017000] });
  await db.initialize();
  let app;
  t.after(async () => {
    if (app) await app.close();
    await db.query(`DROP SCHEMA "${schema}" CASCADE`);
    await db.destroy();
  });
  await db.query(`CREATE SCHEMA "${schema}"`);
  await db.synchronize();
  assert.equal((await db.runMigrations()).length, 1);
  assert.equal((await db.runMigrations()).length, 0);
  const users = db.getRepository(User);
  const accounts = await users.save(['Alice', 'Bob', 'Carol'].map(username => ({
    username, email: username + (username === 'Bob' ? '@mit.edu' : '@example.edu'), eduVerified: true,
    bio: 'Test bio', gamingProfiles: [{ game: 'Chess', preferredRoles: ['Support'], experienceLevel: 'Expert' }],
  })));
  const service = new ConnectionsService(db.getRepository(Connection), users);
  const dm = new DirectMessagesService(db);
  const module = await Test.createTestingModule({
    imports: [JwtModule.register({ secret: randomUUID(), signOptions: { expiresIn: '10m' } })],
    controllers: [ConnectionsController, DirectMessagesController],
    providers: [
      { provide: ConnectionsService, useValue: service },
      { provide: getRepositoryToken(User), useValue: db.getRepository(User) },
      { provide: DirectMessagesService, useValue: dm },
      { provide: SteamService, useValue: {} },
    ],
  }).compile();
  app = module.createNestApplication({ logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const [alice, bob, carol] = accounts;
  const token = module.get(JwtService).sign({ sub: alice.id });
  const api = (id, suffix, method = 'GET', body) => fetch(base + '/connections/' + id + suffix, {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const befriend = async other => { await service.request(alice.id, other.id); await service.accept(other.id, alice.id); };
  assert.equal((await api(alice.id, '/report', 'POST', { reason: 'spam' })).status, 400);
  assert.equal((await api(alice.id, '/endorsement', 'PUT', { endorsed: true })).status, 400);
  assert.equal((await api(bob.id, '/report', 'POST', { reason: 'spam' })).status, 403);
  assert.equal((await api(bob.id, '/endorsement', 'PUT', { endorsed: true })).status, 403);
  assert.equal((await api(bob.id, '/profile')).status, 403);
  await befriend(bob);
  await befriend(carol);
  for (const [user, universityName] of [[bob, 'Massachusetts Institute of Technology'], [carol, null]]) {
    for (const response of [
      await api(user.id, '/preview'),
      await api(user.id, '/profile'),
      await api(user.id, '/endorsement', 'PUT', { endorsed: false }),
    ]) {
      assert.equal(response.status, 200);
      const profile = await response.json();
      assert.equal(profile.universityName, universityName);
      assert.equal(Object.hasOwn(profile, 'email'), false);
      assert.ok(!JSON.stringify(profile).includes(user.email.split('@')[1]));
    }
  }
  await dm.send(alice.id, bob.id, 'Original message');
  await dm.send(bob.id, alice.id, 'Reply');
  await dm.send(alice.id, carol.id, 'Keep this conversation');
  assert.equal((await api(bob.id, '/report', 'POST', { reason: 'other' })).status, 400);
  assert.equal((await api(bob.id, '/report', 'POST', { reason: 'other', customReason: 'Test reason' })).status, 201);
  const [report] = await db.query(`SELECT * FROM "${schema}".player_reports`);
  assert.equal(report.reporter_id, alice.id);
  assert.equal(report.target_id, bob.id);
  assert.equal(report.custom_reason, 'Test reason');
  for (const endorsed of [true, false]) {
    const responses = await Promise.all([1, 2, 3].map(() => api(bob.id, '/endorsement', 'PUT', { endorsed })));
    assert.ok(responses.every(r => r.ok));
    const profile = await (await api(bob.id, '/profile')).json();
    assert.equal(profile.total, Number(endorsed));
    assert.equal(profile.endorsed, endorsed);
    assert.deepEqual(profile.gamingProfiles, bob.gamingProfiles);
    assert.equal(profile.email, undefined);
  }
  const oldBobIds = new Set((await dm.history(alice.id, bob.id)).items.map(message => message.id));
  const carolHistory = await dm.history(alice.id, carol.id);
  assert.equal((await api(bob.id, '', 'DELETE')).status, 200);
  assert.equal((await dm.list(alice.id)).items.length, 1);
  await befriend(bob);
  const newBobMessages = (await dm.history(alice.id, bob.id)).items;
  assert.equal(newBobMessages.length, 1);
  assert.ok(!oldBobIds.has(newBobMessages[0].id));
  assert.deepEqual(await dm.history(alice.id, carol.id), carolHistory);
});
