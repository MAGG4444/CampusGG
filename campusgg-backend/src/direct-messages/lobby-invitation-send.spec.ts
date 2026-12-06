import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { DirectMessagesService } from './direct-messages.service';
import { DirectMessage } from './direct-message.entity';
import { Connection } from '../connections/connection.entity';
import { Lobby } from '../lobbies/lobby.entity';
import { LobbyMember } from '../lobbies/lobby-member.entity';
import { User } from '../users/user.entity';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const L = '33333333-3333-4333-8333-333333333333';
const M = '44444444-4444-4444-8444-444444444444';
function fixture(
  options: {
    nonfriend?: boolean;
    nonmember?: boolean;
    full?: boolean;
    pending?: boolean;
  } = {},
) {
  const createdAt = new Date();
  const saved = {
    id: M,
    senderId: A,
    recipientId: B,
    inviteLobbyId: L,
    inviteAcceptedAt: null,
    createdAt,
    readAt: null,
    content: 'Lobby invitation: Test',
  };
  const messages = {
    findOneBy: jest.fn().mockResolvedValue(options.pending ? saved : null),
    create: jest.fn().mockImplementation((value: unknown) => value),
    save: jest.fn().mockResolvedValue(saved),
  };
  const users = {
    findOneBy: jest
      .fn()
      .mockResolvedValueOnce({ id: A })
      .mockResolvedValueOnce({ id: B }),
  };
  const connections = {
    findOne: jest
      .fn()
      .mockResolvedValue(options.nonfriend ? null : { status: 'accepted' }),
  };
  const manager = {
    getRepository: jest.fn((entity: unknown) =>
      entity === User
        ? users
        : entity === Connection
          ? connections
          : entity === DirectMessage
            ? messages
            : undefined,
    ),
    query: jest.fn().mockResolvedValue([]),
    findOne: jest
      .fn()
      .mockImplementation(
        (entity: unknown, query: { where: { user?: { id: string } } }) =>
          entity === Lobby
            ? { id: L, lobbyName: 'Test', participantLimit: 2 }
            : entity === LobbyMember &&
                query.where.user?.id === A &&
                !options.nonmember
              ? { joinedAt: new Date(createdAt.getTime() - 1000) }
              : null,
      ),
    count: jest.fn().mockResolvedValue(options.full ? 2 : 1),
  };
  const ds = {
    transaction: (work: (m: typeof manager) => unknown) => work(manager),
  };
  return {
    service: new DirectMessagesService(ds as unknown as DataSource),
    messages,
  };
}

describe('Sending lobby invitations', () => {
  it('stores an authenticated recipient-bound message with a one-hour expiration', async () => {
    const { service, messages } = fixture();
    const result = await service.invite(A, B, L);
    expect(messages.create).toHaveBeenCalledWith(
      expect.objectContaining({
        senderId: A,
        recipientId: B,
        inviteLobbyId: L,
        inviteAcceptedAt: null,
      }),
    );
    expect(result.invitation?.expiresAt.getTime()).toBe(
      result.createdAt.getTime() + 3600000,
    );
  });
  it('returns the existing pending invitation instead of sending a duplicate', async () => {
    const { service, messages } = fixture({ pending: true });
    expect((await service.invite(A, B, L)).id).toBe(M);
    expect(messages.save).not.toHaveBeenCalled();
  });
  it('rejects invitations from nonfriends, nonmembers and full lobbies', async () => {
    for (const options of [
      { nonfriend: true },
      { nonmember: true },
      { full: true },
    ]) {
      const { service, messages } = fixture(options);
      await expect(service.invite(A, B, L)).rejects.toBeInstanceOf(
        'full' in options ? ConflictException : ForbiddenException,
      );
      expect(messages.save).not.toHaveBeenCalled();
    }
  });
});
