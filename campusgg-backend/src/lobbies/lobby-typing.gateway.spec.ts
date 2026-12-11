jest.mock('@nestjs/jwt', () => ({ JwtService: jest.fn() }));
import type { JwtService } from '@nestjs/jwt';
import type { Repository } from 'typeorm';
import type { LobbyMember } from './lobby-member.entity';
import { LobbyTypingGateway } from './lobby-typing.gateway';

const lobbyId = '4db2b7c0-9a77-44b6-a9ff-79b482703a8c';
const senderId = '9c7001b0-a83a-471a-a092-2a3e1e354e92';
const peerId = '796501d4-1029-4f69-85a7-e7cc66d9ba7c';

function setup(membership: boolean) {
  const sender = { id: senderId, displayName: 'Campus Player' };
  const existsBy = jest.fn().mockResolvedValue(membership);
  const find = jest
    .fn()
    .mockResolvedValue([{ user: sender }, { user: { id: peerId } }]);
  const jwt = {
    verifyAsync: jest.fn().mockResolvedValue({
      sub: senderId,
      exp: Date.now() / 1000 + 60,
    }),
  };
  const gateway = new LobbyTypingGateway(
    jwt as unknown as JwtService,
    { existsBy, find } as unknown as Repository<LobbyMember>,
  );
  const emit = jest.fn();
  const to = jest.fn(() => ({ volatile: { emit } }));
  Reflect.set(gateway, 'server', { to });
  const socket = {
    connected: true,
    data: {},
    handshake: { auth: { token: 'signed-token', lobbyId } },
    join: jest.fn(),
    emit: jest.fn(),
    once: jest.fn(),
    disconnect: jest.fn(),
  };
  const client = socket as unknown as Parameters<
    LobbyTypingGateway['handleConnection']
  >[0];
  return { gateway, client, socket, emit, to, find, existsBy };
}

describe('Lobby typing', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('relays only to verified lobby peers and rate limits repeated updates', async () => {
    const { gateway, client, socket, emit, to, find, existsBy } = setup(true);
    await gateway.handleConnection(client);
    expect(existsBy).toHaveBeenCalledWith({
      lobby: { id: lobbyId },
      user: { id: senderId, eduVerified: true },
    });
    expect(socket.join).toHaveBeenCalledWith(
      `lobby-typing:${lobbyId}:${senderId}`,
    );
    await gateway.update(client, true);
    await gateway.update(client, true);
    expect(find).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith([`lobby-typing:${lobbyId}:${peerId}`]);
    expect(emit).toHaveBeenCalledWith('lobby-typing:update', {
      userId: senderId,
      name: 'Campus Player',
      typing: true,
    });
    await gateway.update(client, false);
    expect(emit).toHaveBeenLastCalledWith('lobby-typing:update', {
      userId: senderId,
      name: 'Campus Player',
      typing: false,
    });
  });

  it('disconnects nonmembers and stops relaying when a sender leaves', async () => {
    const outsider = setup(false);
    await outsider.gateway.handleConnection(outsider.client);
    expect(outsider.socket.disconnect).toHaveBeenCalled();
    await outsider.gateway.update(outsider.client, true);
    expect(outsider.to).not.toHaveBeenCalled();

    const departed = setup(true);
    await departed.gateway.handleConnection(departed.client);
    departed.find.mockResolvedValue([{ user: { id: peerId } }]);
    await departed.gateway.update(departed.client, true);
    expect(departed.socket.disconnect).toHaveBeenCalled();
    expect(departed.to).not.toHaveBeenCalled();
  });
});
