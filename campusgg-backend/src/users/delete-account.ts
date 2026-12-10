import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { compare } from 'bcryptjs';
import { EntityManager } from 'typeorm';
import { ForumComment } from '../forum/forum-comment.entity';
import { ForumPost } from '../forum/forum-post.entity';
import { removeForumReply } from '../forum/remove-forum-content';
import { LobbyMember } from '../lobbies/lobby-member.entity';
import { Lobby } from '../lobbies/lobby.entity';
import { transferOrCloseLobby } from '../lobbies/transfer-or-close-lobby';
import { redactDeletedAccountModeration } from '../moderation/redact-deleted-account';
import { User } from './user.entity';

export async function deleteAccount(
  manager: EntityManager,
  userId: string,
  password: string,
): Promise<void> {
  const user = await manager.findOne(User, {
    select: { id: true, username: true, password: true },
    where: { id: userId },
    lock: { mode: 'pessimistic_write' },
  });
  if (!user) throw new UnauthorizedException('Account is no longer available.');
  if (!user.password || !(await compare(password, user.password)))
    throw new ForbiddenException('Incorrect password.');

  const memberships = manager
    .createQueryBuilder(LobbyMember, 'member')
    .select('member.lobby_id')
    .where('member.user_id = :userId');
  const lobbies = await manager
    .createQueryBuilder(Lobby, 'lobby')
    .innerJoin('lobby.host', 'host')
    .addSelect('host.id')
    .where(
      `lobby.host_id = :userId OR lobby.id IN (${memberships.getQuery()})`,
      { userId },
    )
    .orderBy('lobby.id', 'ASC')
    .setLock('pessimistic_write', undefined, ['lobby'])
    .getMany();
  await manager.delete(LobbyMember, { user: { id: userId } });
  for (const lobby of lobbies) {
    if (lobby.host.id === userId) await transferOrCloseLobby(manager, lobby);
  }

  await redactDeletedAccountModeration(manager, userId, user.username);
  // Deleting authored posts removes their threads. Owned media is purged by the user FK.
  await manager.delete(ForumPost, { author: { id: userId } });
  const replies = await manager
    .createQueryBuilder(ForumComment, 'reply')
    .select('reply.id', 'id')
    .addSelect('reply.post_id', 'postId')
    .where('reply.author_id = :userId', { userId })
    .orderBy('reply.id', 'ASC')
    .setLock('pessimistic_write')
    .getRawMany<{ id: string; postId: string }>();
  for (const reply of replies) {
    await removeForumReply(manager, reply.postId, reply.id, userId);
  }
  await manager.delete(User, userId);
}
