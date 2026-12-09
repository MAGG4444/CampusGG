import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ForumPost } from './forum-post.entity';
import { ForumPostFollow } from './forum-post-follow.entity';
import { ForumNotificationsService } from './forum-notifications.service';

@Injectable()
export class ForumPostFollowsService {
  constructor(
    @InjectRepository(ForumPostFollow)
    private readonly follows: Repository<ForumPostFollow>,
    @InjectRepository(ForumPost) private readonly posts: Repository<ForumPost>,
    private readonly notifications: ForumNotificationsService,
  ) {}

  async set(userId: string, postId: string, following: boolean) {
    const post = await this.posts.findOne({
      where: { id: postId },
      relations: { author: true },
      select: { id: true, author: { id: true } },
    });
    if (!post) throw new NotFoundException('Forum post not found');
    if (following) {
      await this.notifications.withActivity(this.follows.manager, async (manager, record) => {
        await manager
          .createQueryBuilder()
          .insert()
          .into(ForumPostFollow)
          .values({ userId, postId })
          .orIgnore()
          .execute();
        await record({
          recipientId: post.author.id,
          actorId: userId,
          postId,
          kind: 'post_follow',
        });
      });
    } else {
      await this.follows.delete({ userId, postId });
    }
    return { following: await this.follows.existsBy({ userId, postId }) };
  }

  async status(userId: string, ids: string[]) {
    if (!ids.length) return { followedIds: [] };
    const rows = await this.follows.find({
      where: { userId, postId: In(ids) },
    });
    return { followedIds: rows.map((row) => row.postId) };
  }
}
