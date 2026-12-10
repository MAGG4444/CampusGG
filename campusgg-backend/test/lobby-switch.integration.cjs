const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createFixture } = require('./my-content-fixture.cjs');
const { Lobby } = require('../dist/lobbies/lobby.entity');
const { LobbyMember } = require('../dist/lobbies/lobby-member.entity');

test('direct lobby switches preserve membership on failure and apply host changes exactly once', async t => {
  const fixture = await createFixture();
  t.after(fixture.close);
  const rooms = fixture.db.getRepository(Lobby);
  const members = fixture.db.getRepository(LobbyMember);
  const [successor, host, destinationHost] = fixture.users;
  const [, privateRoom, source] = fixture.lobbies;

  async function post(path, user, body) {
    const response = await fetch(fixture.url + path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fixture.tokens[fixture.users.indexOf(user)]}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    return { status: response.status, data: await response.json() };
  }

  async function expectMembership(user, room, role) {
    const rows = await members.find({ where: { user: { id: user.id } }, relations: { lobby: true } });
    assert.deepEqual(rows.map(row => [row.lobby.id, row.role]), [[room.id, role]]);
  }

  const created = await post('/lobbies', destinationHost, {
    lobbyName: 'Public destination', details: 'A second room', participantLimit: 2, visibility: 'public',
  });
  assert.equal(created.status, 201);
  const destination = created.data;
  async function prompt(user, from, to, consequence) {
    const response = await post(`/lobbies/${to.id}/join`, user);
    assert.equal(response.status, 409);
    const info = response.data.confirmation;
    assert.equal(info.currentLobbyId, from.id);
    assert.equal(info.destinationName, to.lobbyName);
    assert.equal(info.consequence, consequence);
    return { currentLobbyId: info.currentLobbyId, consequence: info.consequence };
  }
  const switchTo = (user, room, confirmation) => post(`/lobbies/${room.id}/switch`, user, confirmation);
  const transfer = await prompt(host, source, destination, 'transfer');
  await rooms.update(destination.id, { participantLimit: 1 });
  assert.equal((await switchTo(host, destination, transfer)).status, 409);
  assert.equal((await switchTo(host, { id: randomUUID() }, transfer)).status, 404);
  assert.equal((await switchTo(host, privateRoom, transfer)).status, 403);
  await rooms.update(destination.id, { participantLimit: 2 });
  assert.equal((await switchTo(host, destination, { ...transfer, consequence: 'close' })).status, 409);
  await expectMembership(host, source, 'host');
  await expectMembership(successor, source, 'member');

  const retries = await Promise.all([switchTo(host, destination, transfer), switchTo(host, destination, transfer)]);
  assert.deepEqual(retries.map(result => result.status), [200, 200]);
  await expectMembership(host, destination, 'member');
  await expectMembership(successor, source, 'host');
  assert.equal((await rooms.findOneOrFail({ where: { id: source.id }, relations: { host: true } })).host.id, successor.id);

  const leave = await prompt(host, destination, source, 'leave');
  assert.equal((await switchTo(host, source, { ...leave, currentLobbyId: privateRoom.id })).status, 409);
  await expectMembership(host, destination, 'member');
  assert.equal((await switchTo(host, source, leave)).status, 200);
  await expectMembership(host, source, 'member');
  const close = await prompt(destinationHost, destination, source, 'close');
  assert.equal((await switchTo(destinationHost, source, close)).status, 200);
  await expectMembership(destinationHost, source, 'member');
  assert.equal(await rooms.existsBy({ id: destination.id }), false);
});
