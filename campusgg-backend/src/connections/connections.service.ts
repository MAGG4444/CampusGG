import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DirectMessage } from '../direct-messages/direct-message.entity';
import type { ReportDto } from '../forum/report.dto';
import { EntityManager, In, Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { knownUniversityFromEmail } from '../users/university';
import { Connection, type Relationship } from './connection.entity';
import { recentPlayersSql, type RecentPlayer } from './recent-players';

export function connectionPairKey(a: string, b: string): string {
  return [a.toLowerCase(), b.toLowerCase()].sort().join(':');
}

export function relationshipFor(
  viewerId: string,
  connection: Connection | null | undefined,
): Relationship {
  if (!connection) return 'none';
  if (
    connection.requesterId !== viewerId &&
    connection.recipientId !== viewerId
  ) {
    return 'none';
  }
  if (connection.status === 'accepted') return 'friend';
  return connection.requesterId === viewerId ? 'outgoing' : 'incoming';
}

@Injectable()
export class ConnectionsService {
  constructor(
    @InjectRepository(Connection)
    private readonly connections: Repository<Connection>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  private async requireViewer(viewerId: string): Promise<string> {
    const id = viewerId.toLowerCase();
    const user = await this.users.findOneBy({ id, eduVerified: true });
    if (!user) throw new ForbiddenException('A verified account is required.');
    return user.id;
  }

  private async requireTarget(
    viewerId: string,
    targetId: string,
  ): Promise<User> {
    const id = targetId.toLowerCase();
    if (id === viewerId) {
      throw new BadRequestException('You cannot connect with yourself.');
    }
    const target = await this.users.findOneBy({ id, eduVerified: true });
    if (!target) throw new NotFoundException('Player not found.');
    return target;
  }

  // Explicit public-field allowlist: never serialize User entities directly.
  private publicPerson(user: User, relationship: Relationship) {
    const profile = user.gamingProfiles?.[0];
    return {
      id: user.id,
      username: user.username,
      name: user.displayName || user.username,
      displayName: user.displayName || user.username,
      bio: user.bio ?? '',
      ...(user.profilePictureVersion !== undefined
        ? { profilePictureVersion: user.profilePictureVersion }
        : {}),
      ...(relationship === 'friend' && {
        gamingProfiles: (user.gamingProfiles ?? []).map(
          ({ game, preferredRoles, experienceLevel }) => ({
            game,
            preferredRoles,
            experienceLevel,
          }),
        ),
      }),
      profileGames: (user.gamingProfiles ?? []).map(({ game }) => game),
      game: profile?.game ?? null,
      experienceLevel: profile?.experienceLevel ?? null,
      relationship,
    };
  }

  async recent(viewer: string): Promise<{ items: RecentPlayer[] }> {
    const viewerId = await this.requireViewer(viewer);
    const connection = this.users.manager.connection;
    const schema =
      (connection.options as { schema?: string }).schema ??
      process.env.DATABASE_SCHEMA ??
      'public';
    const items = await this.users.manager.query<RecentPlayer[]>(
      recentPlayersSql(connection.driver.escape(schema)),
      [viewerId],
    );
    return { items };
  }

  async list(viewer: string, kind: 'friend' | 'incoming' | 'outgoing') {
    const viewerId = await this.requireViewer(viewer);
    const where =
      kind === 'friend'
        ? [
            { requesterId: viewerId, status: 'accepted' as const },
            { recipientId: viewerId, status: 'accepted' as const },
          ]
        : kind === 'incoming'
          ? [{ recipientId: viewerId, status: 'pending' as const }]
          : [{ requesterId: viewerId, status: 'pending' as const }];
    const rows = await this.connections.find({
      where,
      relations: { requester: true, recipient: true },
      order: { updatedAt: 'DESC', id: 'ASC' },
    });
    return {
      items: rows.flatMap((row) => {
        const other =
          row.requesterId === viewerId ? row.recipient : row.requester;
        if (!other?.eduVerified) return [];
        return [
          {
            ...this.publicPerson(other, kind),
            connectionId: row.id,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
        ];
      }),
    };
  }

  async status(viewer: string, targetId: string) {
    const viewerId = await this.requireViewer(viewer);
    const target = await this.requireTarget(viewerId, targetId);
    return {
      userId: target.id,
      relationship: await this.relationship(viewerId, target.id),
    };
  }

  async preview(viewer: string, targetId: string) {
    const viewerId = await this.requireViewer(viewer);
    const target = await this.requireTarget(viewerId, targetId);
    const relationship = await this.relationship(viewerId, target.id);
    const { id, name, username, bio, profilePictureVersion, profileGames } =
      this.publicPerson(target, relationship);
    return {
      id,
      name,
      username,
      universityName: knownUniversityFromEmail(target.email),
      bio,
      profilePictureVersion,
      profileGames,
      relationship,
    };
  }

  private async relationship(viewerId: string, targetId: string) {
    const row = await this.connections.findOneBy({
      pairKey: connectionPairKey(viewerId, targetId),
    });
    return relationshipFor(viewerId, row);
  }

  /** Gate friend-only data behind an accepted connection in either direction. */
  async assertFriends(viewerId: string, targetId: string): Promise<void> {
    const viewer = await this.requireViewer(viewerId);
    const row = await this.connections.findOneBy({
      pairKey: connectionPairKey(viewer, targetId),
    });

    if (relationshipFor(viewer, row) !== 'friend') {
      throw new ForbiddenException('Only accepted friends can access this.');
    }
  }

  async request(viewer: string, targetId: string) {
    const viewerId = await this.requireViewer(viewer);
    const target = await this.requireTarget(viewerId, targetId);
    // INSERT rather than save/upsert: never overwrite the other user's request.
    // The unique canonical pair also protects against simultaneous requests.
    try {
      await this.connections.insert({
        requesterId: viewerId,
        recipientId: target.id,
        pairKey: connectionPairKey(viewerId, target.id),
        status: 'pending',
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException('A connection or request already exists.');
      }
      throw error;
    }
    return { userId: target.id, relationship: 'outgoing' as const };
  }

  async accept(viewer: string, targetId: string) {
    const viewerId = await this.requireViewer(viewer);
    const target = await this.requireTarget(viewerId, targetId);
    await this.connections.manager.transaction(async (manager) => {
      const result = await manager.update(
        Connection,
        { requesterId: target.id, recipientId: viewerId, status: 'pending' },
        { status: 'accepted' },
      );
      if (!result.affected)
        throw new NotFoundException('Incoming request not found.');
      // Exactly one greeting per successful acceptance, committed with the friendship.
      await manager.insert(DirectMessage, {
        senderId: viewerId,
        recipientId: target.id,
        pairKey: connectionPairKey(viewerId, target.id),
        content: 'Hey! Thanks for connecting on CampusGG!',
        readAt: null,
      });
    });
    return { userId: target.id, relationship: 'friend' as const };
  }

  async decline(viewer: string, targetId: string) {
    const viewerId = await this.requireViewer(viewer);
    const target = await this.requireTarget(viewerId, targetId);
    const result = await this.connections.delete({
      requesterId: target.id,
      recipientId: viewerId,
      status: 'pending',
    });
    if (!result.affected)
      throw new NotFoundException('Incoming request not found.');
    return { userId: target.id, relationship: 'none' as const };
  }

  async cancel(viewer: string, targetId: string) {
    const viewerId = await this.requireViewer(viewer);
    const target = await this.requireTarget(viewerId, targetId);
    const result = await this.connections.delete({
      requesterId: viewerId,
      recipientId: target.id,
      status: 'pending',
    });
    if (!result.affected)
      throw new NotFoundException('Outgoing request not found.');
    return { userId: target.id, relationship: 'none' as const };
  }

  async remove(viewer: string, targetId: string) {
    const viewerId = await this.requireViewer(viewer);
    const target = await this.requireTarget(viewerId, targetId);
    const pairKey = connectionPairKey(viewerId, target.id);
    await this.connections.manager.transaction(async (manager) => {
      const result = await manager.delete(Connection, {
        pairKey,
        status: 'accepted',
      });
      if (!result.affected)
        throw new NotFoundException('Friendship not found.');
      await manager.delete(DirectMessage, { pairKey });
    });
    return { userId: target.id, relationship: 'none' as const };
  }

  private async withFriend<T>(
    viewer: string,
    targetId: string,
    operation: (
      manager: EntityManager,
      schema: string,
      viewerId: string,
      target: User,
    ) => Promise<T>,
  ) {
    const viewerId = await this.requireViewer(viewer);
    const target = await this.requireTarget(viewerId, targetId);
    return this.connections.manager.transaction(async (manager) => {
      const row = await manager.findOne(Connection, {
        where: {
          pairKey: connectionPairKey(viewerId, target.id),
          status: 'accepted',
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row)
        throw new ForbiddenException('An accepted friendship is required.');
      const schema = manager.connection.driver.escape(
        (manager.connection.options as { schema?: string }).schema ?? 'public',
      );
      return operation(manager, schema, viewerId, target);
    });
  }

  async profile(viewer: string, targetId: string, endorsed?: boolean) {
    return this.withFriend(
      viewer,
      targetId,
      async (manager, schema, viewerId, target) => {
        const table = `${schema}.player_endorsements`;
        const parameters = [target.id, viewerId];
        if (endorsed === true) {
          await manager.query(
            `INSERT INTO ${table} (target_id, viewer_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
            parameters,
          );
        } else if (endorsed === false) {
          await manager.query(
            `DELETE FROM ${table} WHERE target_id=$1 AND viewer_id=$2`,
            parameters,
          );
        }
        const [feedback] = await manager.query<
          Array<{ total: number; endorsed: boolean }>
        >(
          `SELECT count(*)::int AS total, coalesce(bool_or(viewer_id=$2),false) AS endorsed FROM ${table} WHERE target_id=$1`,
          parameters,
        );
        return {
          ...this.publicPerson(target, 'friend'),
          universityName: knownUniversityFromEmail(target.email),
          steamLinked: Boolean(target.steamId),
          ...feedback,
        };
      },
    );
  }

  async report(viewer: string, targetId: string, dto: ReportDto) {
    return this.withFriend(
      viewer,
      targetId,
      async (manager, schema, viewerId, target) => {
        await manager.query(
          `INSERT INTO ${schema}.player_reports
        (target_id, reporter_id, reason, custom_reason, details) VALUES ($1,$2,$3,$4,$5)`,
          [
            target.id,
            viewerId,
            dto.reason,
            dto.reason === 'other' ? dto.customReason!.trim() : null,
            dto.details?.trim() || null,
          ],
        );
        return { submitted: true };
      },
    );
  }

  async search(viewer: string, query: string) {
    const viewerId = await this.requireViewer(viewer);
    const q = query.trim();
    if (q.length < 2 || q.length > 100) {
      throw new BadRequestException('Search must contain 2 to 100 characters.');
    }
    // Literal substring matching, parameterized; no email search or wildcards.
    const people = await this.users
      .createQueryBuilder('u')
      .where('u.edu_verified = true AND u.id <> :viewerId', { viewerId })
      .andWhere(
        "(strpos(lower(u.username), lower(:q)) > 0 OR strpos(lower(coalesce(u.display_name, '')), lower(:q)) > 0)",
        { q },
      )
      .orderBy('u.username', 'ASC')
      .addOrderBy('u.id', 'ASC')
      .take(30)
      .getMany();
    if (!people.length) return { items: [] };
    const rows = await this.connections.findBy({
      pairKey: In(
        people.map((person) => connectionPairKey(viewerId, person.id)),
      ),
    });
    const byPair = new Map(rows.map((row) => [row.pairKey, row]));
    return {
      items: people.map((person) =>
        this.publicPerson(
          person,
          relationshipFor(
            viewerId,
            byPair.get(connectionPairKey(viewerId, person.id)),
          ),
        ),
      ),
    };
  }
}
