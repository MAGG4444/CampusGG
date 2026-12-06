import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { EntityManager, Repository } from 'typeorm';
import { LobbiesService } from './lobbies.service';
import { Lobby, LobbyVisibility } from './lobby.entity';
import { LobbyMember } from './lobby-member.entity';
import { Connection } from '../connections/connection.entity';
import { DirectMessage } from '../direct-messages/direct-message.entity';
import type { UsersService } from '../users/users.service';

const lobbyId = '11111111-1111-4111-8111-111111111111';
const receiver = '22222222-2222-4222-8222-222222222222';
const sender = '33333333-3333-4333-8333-333333333333';
const messageId = '44444444-4444-4444-8444-444444444444';
function fixture(
  options: {
    age?: number;
    invalid?: boolean;
    used?: boolean;
    full?: boolean;
    member?: boolean;
    unfriend?: boolean;
    inviterLeft?: boolean;
  } = {},
) {
  const user = { id: receiver, eduVerified: true };
  const lobby = {
    id: lobbyId,
    visibility: LobbyVisibility.PRIVATE,
    participantLimit: 2,
  };
  const createdAt = new Date(Date.now() - (options.age ?? 1000));
  const invitation = {
    id: messageId,
    senderId: sender,
    recipientId: receiver,
    inviteLobbyId: lobbyId,
    createdAt,
    inviteAcceptedAt: options.used ? new Date() : null,
  };
  const findOne = jest
    .fn()
    .mockImplementation(
      (entity: unknown, query: { where: { user?: { id: string } } }) => {
        if (entity === Lobby) return lobby;
        if (entity === DirectMessage)
          return options.invalid ? null : invitation;
        if (entity === Connection)
          return options.unfriend ? null : { status: 'accepted' };
        if (entity === LobbyMember)
          return query.where.user?.id === sender
            ? options.inviterLeft
              ? null
              : { joinedAt: new Date(createdAt.getTime() - 1000) }
            : options.member
              ? { id: 'existing' }
              : null;
        return null;
      },
    );
  const manager = {
    findOne,
    findOneOrFail: jest.fn().mockResolvedValue(user),
    count: jest.fn().mockResolvedValue(options.full ? 2 : 1),
    create: jest.fn().mockReturnValue({}),
    save: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const repo = {
    manager: {
      transaction: (work: (m: EntityManager) => Promise<void>) =>
        work(manager as unknown as EntityManager),
    },
  };
  const users = { findOne: jest.fn().mockResolvedValue(user) };
  return {
    service: new LobbiesService(
      repo as unknown as Repository<Lobby>,
      users as unknown as UsersService,
    ),
    manager,
  };
}

describe('Lobby invitation acceptance', () => {
  it('joins a private lobby and consumes a recipient-bound invitation', async () => {
    const { service, manager } = fixture();
    await service.joinLobby(lobbyId, receiver, messageId);
    expect(manager.findOne).toHaveBeenCalledWith(DirectMessage, {
      where: { id: messageId, recipientId: receiver, inviteLobbyId: lobbyId },
    });
    expect(manager.save).toHaveBeenCalledTimes(1);
    expect(manager.update).toHaveBeenCalledWith(DirectMessage, messageId, {
      inviteAcceptedAt: expect.any(Date) as Date,
    });
  });
  const invalidCases = [
    [{ age: 3600000 }, ConflictException],
    [{ used: true }, ConflictException],
    [{ invalid: true }, ForbiddenException],
    [{ full: true }, ConflictException],
    [{ member: true }, ConflictException],
    [{ unfriend: true }, ForbiddenException],
    [{ inviterLeft: true }, ForbiddenException],
  ] as const;
  for (const [options, exception] of invalidCases) {
    it(
      'rejects invalid invitations without creating membership: ' +
        JSON.stringify(options),
      async () => {
        const { service, manager } = fixture(options);
        await expect(
          service.joinLobby(lobbyId, receiver, messageId),
        ).rejects.toBeInstanceOf(exception);
        expect(manager.save).not.toHaveBeenCalled();
        expect(manager.update).not.toHaveBeenCalled();
      },
    );
  }
});
