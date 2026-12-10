import {
  MyContentItemDto,
  MyContentPageDto,
  MyContentQueryDto,
} from '../common/dto/my-content.dto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import {
  And,
  EntityManager,
  Equal,
  FindOptionsWhere,
  In,
  Raw,
  Repository,
} from 'typeorm';

import { UsersService } from '../users/users.service';
import {
  canonicalGameName,
  canonicalRole,
  gameMatchKeys,
} from '../common/games.config';
import {
  LOBBY_STALE_HOURS,
  MAX_RECOMMENDATION_CANDIDATES,
} from '../recommendations/recommendation.config';
import type { CreateLobbyDto, PublishLobbyDto } from './dto/create-lobby.dto';
import type { SwitchLobbyDto } from './dto/switch-lobby.dto';
import { SearchLobbiesDto } from './dto/search-lobbies.dto';
import { Lobby, LobbyVisibility } from './lobby.entity';
import { LobbyMember, LobbyMemberRole } from './lobby-member.entity';
import { User } from '../users/user.entity';
import { DirectMessage } from '../direct-messages/direct-message.entity';
import { Connection } from '../connections/connection.entity';
import { connectionPairKey } from '../connections/connections.service';
import { invitationExpired } from './lobby-invitation';
import { transferOrCloseLobby } from './transfer-or-close-lobby';

@Injectable()
export class LobbiesService {
  constructor(
    @InjectRepository(Lobby)
    private readonly lobbiesRepository: Repository<Lobby>,
    private readonly usersService: UsersService,
  ) {}

  async findMine(
    userId: string,
    query: MyContentQueryDto,
  ): Promise<MyContentPageDto> {
    const { page, limit } = query;
    // Filter ownership in SQL; no membership/author lookup per result.
    const owned = this.lobbiesRepository
      .createQueryBuilder('lobby')
      .where('lobby.host_id = :userId', { userId });
    const [items, total] = await Promise.all([
      owned
        .clone()
        .select('lobby.id', 'id')
        .addSelect('lobby.lobbyName', 'title')
        .addSelect('LEFT(lobby.details, 240)', 'preview')
        .addSelect('lobby.createdAt', 'createdAt')
        .orderBy('lobby.createdAt', 'DESC')
        .addOrderBy('lobby.id', 'DESC')
        .offset((page - 1) * limit)
        .limit(limit)
        .getRawMany<MyContentItemDto>(),
      owned.getCount(),
    ]);
    return { items, total, page, limit };
  }

  async findMyMemberships(
    userId: string,
  ): Promise<Array<{ lobbyId: string; role: LobbyMemberRole }>> {
    const memberships = await this.lobbiesRepository.manager.find(LobbyMember, {
      where: { user: { id: userId } },
      relations: { lobby: true },
    });
    return memberships.map((membership) => ({
      lobbyId: membership.lobby.id,
      role: membership.role,
    }));
  }

  // ============================================================
  // GET ALL LOBBIES
  // Retrieve lobbies from PostgreSQL with optional filters
  // ============================================================

  private visibleLobbyWhere(
    search: FindOptionsWhere<Lobby>,
    viewerId?: string,
    detailId?: string,
  ): FindOptionsWhere<Lobby> | FindOptionsWhere<Lobby>[] {
    const base = detailId ? { ...search, id: detailId } : search;
    // Private rooms keep their existing direct-link preview, outside discovery.
    const unrestricted = {
      ...base,
      visibility: detailId
        ? In([LobbyVisibility.PUBLIC, LobbyVisibility.PRIVATE])
        : LobbyVisibility.PUBLIC,
    };
    if (!viewerId) return unrestricted;

    const manager = this.lobbiesRepository.manager;
    const joined = Raw(
      (id) => {
        const memberships = manager
          .createQueryBuilder(LobbyMember, 'membership')
          .select('membership.lobby_id')
          .where('membership.user_id = :viewerId');
        return `${id} IN (${memberships.getQuery()})`;
      },
      { viewerId },
    );
    const friendHost = Raw(
      (id) => {
        const friends = manager
          .createQueryBuilder(Connection, 'friendship')
          .select(
            'CASE WHEN friendship.requesterId = :viewerId THEN friendship.recipientId ELSE friendship.requesterId END',
          )
          .where("friendship.status = 'accepted'")
          .andWhere(
            '(friendship.requesterId = :viewerId OR friendship.recipientId = :viewerId)',
          );
        return `${id} IN (${friends.getQuery()})`;
      },
      { viewerId },
    );
    return [
      unrestricted,
      { ...base, id: detailId ? And(Equal(detailId), joined) : joined },
      {
        ...base,
        visibility: LobbyVisibility.FRIENDS,
        host: { id: friendHost },
      },
    ];
  }

  async findAll(
    filters: SearchLobbiesDto = {},
    userId?: string,
  ): Promise<Array<Lobby & { memberCount: number }>> {
    const gameKeys = gameMatchKeys(filters.game);
    const search = {
      ...(gameKeys.length
        ? {
            game: Raw((alias) => `LOWER(${alias}) IN (:...gameKeys)`, {
              gameKeys,
            }),
          }
        : {}),
      ...(filters.skillLevel ? { skillLevel: filters.skillLevel } : {}),
    };
    const lobbies = await this.lobbiesRepository.find({
      relations: { host: true },
      select: {
        id: true,
        lobbyName: true,
        subtitle: true,
        details: true,
        tags: true,
        game: true,
        skillLevel: true,
        neededRoles: true,
        participantLimit: true,
        visibility: true,
        createdAt: true,
        updatedAt: true,
        host: { id: true, username: true },
      },
      where: this.visibleLobbyWhere(search, userId),
      order: {
        createdAt: 'DESC',
      },
    });
    if (lobbies.length === 0) return [];
    const counts = await this.lobbiesRepository.manager
      .getRepository(LobbyMember)
      .createQueryBuilder('member')
      .select('member.lobby_id', 'lobbyId')
      .addSelect('COUNT(*)', 'count')
      .where('member.lobby_id IN (:...lobbyIds)', {
        lobbyIds: lobbies.map(({ id }) => id),
      })
      .groupBy('member.lobby_id')
      .getRawMany<{ lobbyId: string; count: string }>();
    const byLobby = new Map(
      counts.map(({ lobbyId, count }) => [lobbyId, Number(count)]),
    );
    return lobbies.map((lobby) => ({
      ...lobby,
      memberCount: byLobby.get(lobby.id) ?? 0,
    }));
  }

  // ============================================================
  // RECOMMENDATION CANDIDATES
  // Public, joinable lobbies for the recommendation scorer.
  // ============================================================

  async findRecommendationCandidates(
    viewerId: string,
    game?: string,
  ): Promise<Array<Lobby & { memberCount: number }>> {
    const gameKeys = gameMatchKeys(game);
    if (game && gameKeys.length === 0) return [];

    const staleBefore = new Date(
      Date.now() - LOBBY_STALE_HOURS * 60 * 60 * 1000,
    );
    const query = this.lobbiesRepository
      .createQueryBuilder('lobby')
      .leftJoinAndSelect('lobby.host', 'host')
      .select([
        'lobby.id',
        'lobby.lobbyName',
        'lobby.subtitle',
        'lobby.details',
        'lobby.tags',
        'lobby.game',
        'lobby.skillLevel',
        'lobby.neededRoles',
        'lobby.participantLimit',
        'lobby.visibility',
        'lobby.createdAt',
        'lobby.updatedAt',
        'host.id',
        'host.username',
        'host.email',
        'host.gamingProfiles',
      ])
      .where('lobby.visibility = :visibility', {
        visibility: LobbyVisibility.PUBLIC,
      })
      .andWhere('lobby.updatedAt >= :staleBefore', { staleBefore })
      .orderBy('lobby.updatedAt', 'DESC')
      .take(MAX_RECOMMENDATION_CANDIDATES);

    if (gameKeys.length > 0) {
      query.andWhere('LOWER(lobby.game) IN (:...gameKeys)', { gameKeys });
    }

    const lobbies = await query.getMany();
    if (lobbies.length === 0) return [];

    const counts = await this.lobbiesRepository.manager
      .getRepository(LobbyMember)
      .createQueryBuilder('member')
      .select('member.lobby_id', 'lobbyId')
      .addSelect('COUNT(*)', 'count')
      .where('member.lobby_id IN (:...lobbyIds)', {
        lobbyIds: lobbies.map(({ id }) => id),
      })
      .groupBy('member.lobby_id')
      .getRawMany<{ lobbyId: string; count: string }>();
    const byLobby = new Map(
      counts.map(({ lobbyId, count }) => [lobbyId, Number(count)]),
    );

    return lobbies
      .map((lobby) => ({
        ...lobby,
        memberCount: byLobby.get(lobby.id) ?? 0,
      }))
      .filter(
        (lobby) =>
          lobby.host.id !== viewerId &&
          (lobby.participantLimit == null ||
            lobby.memberCount < lobby.participantLimit),
      );
  }

  /** The lobby the user currently belongs to, if any. */
  async findCurrentLobbyId(userId: string): Promise<string | null> {
    const membership = await this.lobbiesRepository.manager.findOne(
      LobbyMember,
      {
        where: { user: { id: userId } },
        relations: { lobby: true },
      },
    );
    return membership?.lobby.id ?? null;
  }

  // ============================================================
  // GET LOBBY BY ID
  // Retrieve a specific lobby using its UUID
  // ============================================================

  async findOne(id: string, viewerId?: string): Promise<Lobby> {
    const lobby = await this.lobbiesRepository.findOne({
      where: this.visibleLobbyWhere({}, viewerId, id),
    });

    if (!lobby) {
      throw new NotFoundException(`Lobby ${id} not found`);
    }

    return lobby;
  }

  // ============================================================
  // CREATE LOBBY
  // Create a lobby and automatically register its host
  // ============================================================

  async create(
    createLobbyDto: PublishLobbyDto,
    hostUserId: string,
  ): Promise<Lobby> {
    // Verify that the hosting user exists
    const host = await this.usersService.findOne(hostUserId);
    const gameInput = createLobbyDto.game?.trim();
    const game = gameInput ? canonicalGameName(gameInput) : null;
    const neededRoles = (createLobbyDto.neededRoles ?? []).map((role) => {
      const canonical = canonicalRole(game, role);
      if (!canonical) {
        throw new BadRequestException(
          `Invalid needed role for ${game ?? 'this lobby'}: ${role}`,
        );
      }
      return canonical;
    });

    // Create lobby and host membership in one transaction
    return this.lobbiesRepository.manager.transaction(async (manager) => {
      await manager.findOneOrFail(User, {
        where: { id: hostUserId },
        lock: { mode: 'pessimistic_write' },
      });
      const { confirmation } = createLobbyDto;
      const existing = await manager.findOne(LobbyMember, {
        where: { user: { id: hostUserId } },
        relations: { lobby: true },
      });
      const current = existing
        ? await manager.findOne(Lobby, {
            where: { id: existing.lobby.id },
            lock: { mode: 'pessimistic_write' },
          })
        : null;
      // A leave or host transfer can finish while waiting for the lobby lock.
      const membership = current
        ? await manager.findOne(LobbyMember, {
            where: { lobby: { id: current.id }, user: { id: hostUserId } },
          })
        : null;
      if (current && membership) {
        await this.switchMembership(manager, current, membership, confirmation);
      } else if (confirmation) {
        throw new ConflictException({
          code: 'LOBBY_MEMBERSHIP_CHANGED',
          message:
            'You are no longer in that lobby. Select Create Lobby to continue.',
        });
      }
      // Construct the lobby entity
      const lobby = manager.create(Lobby, {
        lobbyName: createLobbyDto.lobbyName,
        subtitle: createLobbyDto.subtitle ?? null,
        details: createLobbyDto.details?.trim() ?? '',
        tags: createLobbyDto.tags ?? [],
        game,
        skillLevel: createLobbyDto.skillLevel ?? null,
        neededRoles,
        participantLimit: createLobbyDto.participantLimit ?? null,
        visibility: createLobbyDto.visibility ?? LobbyVisibility.PUBLIC,
        host,
      });

      // Save the lobby to PostgreSQL
      const savedLobby = await manager.save(Lobby, lobby);

      // Automatically register the host as a participant
      const hostMembership = manager.create(LobbyMember, {
        lobby: savedLobby,
        user: host,
        role: LobbyMemberRole.HOST,
      });

      // Save the host membership
      await manager.save(LobbyMember, hostMembership);

      return savedLobby;
    });
  }

  async isMember(lobbyId: string, userId: string): Promise<boolean> {
    return !!(await this.lobbiesRepository.manager.findOne(LobbyMember, {
      where: { lobby: { id: lobbyId }, user: { id: userId } },
    }));
  }

  // ============================================================
  // JOIN LOBBY
  // Add a user to an existing public lobby
  // ============================================================

  async joinLobby(
    lobbyId: string,
    userId: string,
    invitationId?: string,
    confirmation?: SwitchLobbyDto,
  ): Promise<LobbyMemberRole> {
    return this.lobbiesRepository.manager.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) throw new NotFoundException(`User ${userId} not found`);

      // Opposing switches must take the two lobby locks in the same order.
      const ids = confirmation
        ? [...new Set([lobbyId, confirmation.currentLobbyId])].sort()
        : [lobbyId];
      let lobby: Lobby | null = null;
      for (const id of ids) {
        const locked = await manager.findOne(Lobby, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (id === lobbyId) lobby = locked;
      }

      // Check if the lobby exists
      if (!lobby) {
        throw new NotFoundException('Lobby not found');
      }

      // Only server-created, recipient-bound invitations unlock private lobbies.
      let invitation: DirectMessage | null = null;
      if (invitationId) {
        if (!user.eduVerified)
          throw new ForbiddenException('A verified account is required.');
        invitation = await manager.findOne(DirectMessage, {
          where: {
            id: invitationId,
            recipientId: userId,
            inviteLobbyId: lobbyId,
          },
        });
        if (!invitation)
          throw new ForbiddenException('Invalid lobby invitation.');
        if (invitation.inviteAcceptedAt)
          throw new ConflictException(
            'This invitation has already been accepted.',
          );
        if (invitationExpired(invitation.createdAt))
          throw new ConflictException('This invitation has expired.');
        const friendship = await manager.findOne(Connection, {
          where: {
            pairKey: connectionPairKey(invitation.senderId, userId),
            status: 'accepted',
          },
          lock: { mode: 'pessimistic_read' },
        });
        const inviter = await manager.findOne(LobbyMember, {
          where: { lobby: { id: lobbyId }, user: { id: invitation.senderId } },
        });
        if (
          !friendship ||
          !inviter ||
          inviter.joinedAt.getTime() > invitation.createdAt.getTime()
        )
          throw new ForbiddenException('The invitation is no longer valid.');
      } else if (lobby.visibility !== LobbyVisibility.PUBLIC) {
        throw new ForbiddenException('This lobby requires an invitation');
      }

      const existingMembership = await manager.findOne(LobbyMember, {
        where: { user: { id: userId } },
        relations: { lobby: true },
      });
      if (existingMembership?.lobby.id === lobbyId) {
        if (confirmation && !invitation) return existingMembership.role;
        throw new ConflictException({
          code: 'ALREADY_IN_TARGET_LOBBY',
          message: 'You already belong to this lobby.',
        });
      }
      if (!existingMembership && confirmation) {
        throw new ConflictException({
          code: 'LOBBY_MEMBERSHIP_CHANGED',
          message:
            'Your previous lobby membership ended. Choose Join Lobby to continue.',
        });
      }

      // Count all existing participants, including the host
      const memberCount = await manager.count(LobbyMember, {
        where: {
          lobby: { id: lobbyId },
        },
      });

      // Prevent joining if the lobby is full
      if (
        lobby.participantLimit != null &&
        memberCount >= lobby.participantLimit
      ) {
        throw new ConflictException('Lobby is full');
      }

      if (existingMembership) {
        await this.switchMembership(
          manager,
          existingMembership.lobby,
          existingMembership,
          confirmation,
          lobby.lobbyName,
        );
      }

      // Create the new membership
      const membership = manager.create(LobbyMember, {
        lobby,
        user,
        role: LobbyMemberRole.MEMBER,
      });

      // Consume the invitation atomically with membership creation.
      if (invitation && invitationExpired(invitation.createdAt))
        throw new ConflictException('This invitation has expired.');
      await manager.save(LobbyMember, membership);
      if (invitation) {
        await manager.update(DirectMessage, invitation.id, {
          inviteAcceptedAt: new Date(),
        });
      }
      return LobbyMemberRole.MEMBER;
    });
  }

  // ============================================================
  // LEAVE LOBBY
  // Remove an existing member from a lobby
  // ============================================================

  async leaveLobby(lobbyId: string, userId: string): Promise<void> {
    await this.lobbiesRepository.manager.transaction(async (manager) => {
      // Lock the lobby to synchronize membership changes
      const lobby = await manager.findOne(Lobby, {
        where: { id: lobbyId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lobby) {
        throw new NotFoundException('Lobby not found');
      }

      // Find the user's existing membership
      const membership = await manager.findOne(LobbyMember, {
        where: {
          lobby: { id: lobbyId },
          user: { id: userId },
        },
      });

      if (!membership) {
        throw new NotFoundException('User is not a member of this lobby');
      }

      await this.leaveMembership(manager, lobby, membership);
    });
  }

  private async switchMembership(
    manager: EntityManager,
    currentLobby: Lobby,
    membership: LobbyMember,
    confirmation?: SwitchLobbyDto,
    destinationName?: string,
  ): Promise<void> {
    const consequence = await this.departureConsequence(
      manager,
      currentLobby,
      membership,
    );
    if (
      confirmation?.currentLobbyId !== currentLobby.id ||
      confirmation.consequence !== consequence
    ) {
      throw new ConflictException({
        message: 'You already belong to an active lobby.',
        confirmation: {
          currentLobbyId: currentLobby.id,
          currentLobbyName: currentLobby.lobbyName,
          ...(destinationName !== undefined ? { destinationName } : {}),
          consequence,
        },
      });
    }
    await this.leaveMembership(manager, currentLobby, membership);
  }

  private async departureConsequence(
    manager: EntityManager,
    lobby: Lobby,
    membership: LobbyMember,
  ): Promise<SwitchLobbyDto['consequence']> {
    if (membership.role !== LobbyMemberRole.HOST) return 'leave';
    const count = await manager.count(LobbyMember, {
      where: { lobby: { id: lobby.id } },
    });
    return count > 1 ? 'transfer' : 'close';
  }

  private async leaveMembership(
    manager: EntityManager,
    lobby: Lobby,
    membership: LobbyMember,
  ) {
    if (membership.role === LobbyMemberRole.HOST) {
      if ((await transferOrCloseLobby(manager, lobby)) === 'closed') return;
    }

    // Remove the user's membership from PostgreSQL
    await manager.remove(LobbyMember, membership);
  }

  async editLobby(lobbyId: string, userId: string, dto: CreateLobbyDto) {
    return this.lobbiesRepository.manager.transaction(async (manager) => {
      const lobby = await manager.findOne(Lobby, {
        where: { id: lobbyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lobby) throw new NotFoundException('Lobby not found');
      const host = await manager.findOne(LobbyMember, {
        where: {
          lobby: { id: lobbyId },
          user: { id: userId },
          role: LobbyMemberRole.HOST,
        },
      });
      if (!host)
        throw new ForbiddenException(
          'Only the current host can edit this lobby.',
        );
      const lobbyName = dto.lobbyName.trim();
      const details = dto.details?.trim() ?? '';
      if (!lobbyName) throw new BadRequestException('Lobby name is required.');
      const game = dto.game?.trim() ? canonicalGameName(dto.game.trim()) : null;
      const neededRoles = (dto.neededRoles ?? []).map((role) => {
        const canonical = canonicalRole(game, role);
        if (!canonical)
          throw new BadRequestException(`Invalid needed role: ${role}`);
        return canonical;
      });
      const count = await manager.count(LobbyMember, {
        where: { lobby: { id: lobbyId } },
      });
      if (dto.participantLimit != null && dto.participantLimit < count)
        throw new ConflictException(
          'Maximum players cannot be below the current member count.',
        );
      const updated = await manager.save(
        Lobby,
        Object.assign(lobby, {
          lobbyName,
          details,
          game,
          neededRoles,
          ...(dto.subtitle !== undefined && {
            subtitle: dto.subtitle?.trim() || null,
          }),
          skillLevel: dto.skillLevel?.trim() || null,
          tags: [
            ...new Set(
              (dto.tags ?? []).map((tag) => tag.trim()).filter(Boolean),
            ),
          ],
          participantLimit: dto.participantLimit ?? null,
          visibility: dto.visibility ?? lobby.visibility,
        }),
      );
      // Do not serialize a full host User entity.
      const {
        id,
        subtitle,
        tags,
        skillLevel,
        participantLimit,
        visibility,
        createdAt,
        updatedAt,
      } = updated;
      return {
        id,
        lobbyName,
        details,
        game,
        neededRoles,
        subtitle,
        tags,
        skillLevel,
        participantLimit,
        visibility,
        createdAt,
        updatedAt,
      };
    });
  }

  async deleteLobby(lobbyId: string, userId: string): Promise<void> {
    await this.lobbiesRepository.manager.transaction(async (manager) => {
      const lobby = await manager.findOne(Lobby, {
        where: { id: lobbyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lobby) throw new NotFoundException('Lobby not found');
      const membership = await manager.findOne(LobbyMember, {
        where: {
          lobby: { id: lobbyId },
          user: { id: userId },
          role: LobbyMemberRole.HOST,
        },
      });
      if (!membership)
        throw new ForbiddenException(
          'Only the current host can delete this lobby',
        );
      await manager.remove(Lobby, lobby);
    });
  }

  // Retrieve the actual participants of a lobby.
  async findMembers(
    lobbyId: string,
    viewerId?: string,
  ): Promise<
    Array<{
      id: string;
      username: string;
      displayName: string | null;
      profilePictureVersion?: string | null;
      role: LobbyMemberRole;
    }>
  > {
    // Preserve our existing 404 behavior.
    await this.findOne(lobbyId, viewerId);

    const memberships = await this.lobbiesRepository.manager
      .getRepository(LobbyMember)
      .find({
        where: {
          lobby: { id: lobbyId },
        },
        relations: {
          user: true,
        },
        order: {
          joinedAt: 'ASC',
        },
      });

    // Return only information needed by the frontend.
    return memberships.map((membership) => ({
      id: membership.user.id,
      username: membership.user.username,
      displayName: membership.user.displayName ?? null,
      ...(membership.user.profilePictureVersion !== undefined
        ? { profilePictureVersion: membership.user.profilePictureVersion }
        : {}),
      role: membership.role,
    }));
  }
}
