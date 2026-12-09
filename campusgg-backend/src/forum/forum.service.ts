import {
  MyContentItemDto,
  MyContentPageDto,
  MyContentQueryDto,
} from '../common/dto/my-content.dto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User } from '../users/user.entity';
import { ForumPost } from './forum-post.entity';
import { encodePostImage } from './post-image';
import { ForumChannel } from './forum-channel.entity';
import { ForumComment } from './forum-comment.entity';
import { ForumPostLike } from './forum-post-like.entity';
import { CreateForumPostDto } from './dto/create-forum-post.dto';
import { UpdateForumPostDto } from './dto/update-forum-post.dto';
import { ForumNotificationsService } from './forum-notifications.service';

@Injectable()
export class ForumService {
  constructor(
    @InjectRepository(ForumPost)
    private readonly posts: Repository<ForumPost>,

    @InjectRepository(User)
    private readonly users: Repository<User>,

    @InjectRepository(ForumPostLike)
    private readonly likes: Repository<ForumPostLike>,

    @InjectRepository(ForumChannel)
    private readonly channels: Repository<ForumChannel>,
    private readonly notifications: ForumNotificationsService,
  ) {}

  async findMine(
    userId: string,
    query: MyContentQueryDto,
  ): Promise<MyContentPageDto> {
    const { page, limit } = query;

    // Filter ownership in SQL; no author lookup is needed for each result.
    const owned = this.posts
      .createQueryBuilder('post')
      .where('post.author_id = :userId', { userId });

    const [items, total] = await Promise.all([
      owned
        .clone()
        .select('post.id', 'id')
        .addSelect('post.title', 'title')
        .addSelect('LEFT(post.content, 240)', 'preview')
        .addSelect('post.createdAt', 'createdAt')
        .orderBy('post.createdAt', 'DESC')
        .addOrderBy('post.id', 'DESC')
        .offset((page - 1) * limit)
        .limit(limit)
        .getRawMany<MyContentItemDto>(),
      owned.getCount(),
    ]);

    return { items, total, page, limit };
  }

  private baseQuery() {
    return this.posts
      .createQueryBuilder('post')
      .innerJoin('post.author', 'author')
      .select([
        'post.id',
        'post.title',
        'post.content',
        'post.hasImage',
        'post.game',
        'post.createdAt',
        'post.updatedAt',
        'author.id',
        'author.username',
        'author.displayName',
      ]);
  }

  private async attachLikeCounts(posts: ForumPost[]): Promise<void> {
    if (posts.length === 0) return;

    const postIds = posts.map((post) => post.id);

    const results = await this.likes
      .createQueryBuilder('like')
      .innerJoin('like.post', 'post')
      .select('post.id', 'postId')
      .addSelect('COUNT(*) FILTER (WHERE NOT like.isDislike)', 'likeCount')
      .addSelect('COUNT(*) FILTER (WHERE like.isDislike)', 'dislikeCount')
      .where('post.id IN (:...postIds)', { postIds })
      .groupBy('post.id')
      .getRawMany<{
        postId: string;
        likeCount: string;
        dislikeCount: string;
      }>();

    const counts = new Map(
      results.map((row) => [row.postId, row]),
    );

    for (const post of posts) {
      const totals = counts.get(post.id);
      post.likeCount = Number(totals?.likeCount ?? 0);
      post.dislikeCount = Number(totals?.dislikeCount ?? 0);
    }
  }

  async getPostImage(id: string): Promise<Buffer> {
    const post = await this.posts.createQueryBuilder('post').select('post.id').addSelect('post.image').where('post.id = :id AND post.has_image = true', { id }).getOne();
    if (!post?.image) throw new NotFoundException('Post image not found');
    return post.image;
  }

  async create(dto: CreateForumPostDto, userId: string, image?: Buffer) {
    const author = await this.users.findOneBy({
      id: userId,
      eduVerified: true,
    });

    if (!author) {
      throw new ForbiddenException('A verified account is required');
    }

    const slug = dto.channelSlug?.trim().toLowerCase();
    const game = dto.game?.trim().toLowerCase();
    if (!slug && !game)
      throw new BadRequestException('A valid game channel is required');
    const channel = slug
      ? await this.channels.findOneBy({ slug })
      : await this.channels
          .createQueryBuilder('channel')
          .where(':game = ANY(channel.aliases)', { game })
          .getOne();
    if (!channel || (game && !channel.aliases.includes(game))) {
      throw new BadRequestException('Invalid game channel');
    }
    const post = this.posts.create({
      title: dto.title.trim(),
      content: dto.content.trim(),
      game: channel.name,
      author,
      ...(image !== undefined ? { image: encodePostImage(image), hasImage: true } : {}),
    });

    const saved = await this.posts.save(post);

    return this.findOne(saved.id);
  }

  async findAll(page = 1, limit = 25) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));

    const [posts, total] = await this.baseQuery()
      .orderBy('post.createdAt', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit)
      .getManyAndCount();

    // Attach like counts to the retrieved posts
    await this.attachLikeCounts(posts);

    return {
      posts,
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async findChannelPosts(aliases: string[], page = 1, limit = 25) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const [posts, total] = await this.baseQuery()
      .where('LOWER(TRIM(post.game)) IN (:...aliases)', { aliases })
      .orderBy('post.createdAt', 'DESC')
      .addOrderBy('post.id', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit)
      .getManyAndCount();
    await this.attachLikeCounts(posts);
    const counts = posts.length
      ? await this.posts.manager
          .getRepository(ForumComment)
          .createQueryBuilder('comment')
          .select('comment.post_id', 'postId')
          .addSelect('COUNT(*)', 'count')
          .where('comment.post_id IN (:...ids)', {
            ids: posts.map((post) => post.id),
          })
          .groupBy('comment.post_id')
          .getRawMany<{ postId: string; count: string }>()
      : [];
    const byPost = new Map(
      counts.map((row) => [row.postId, Number(row.count)]),
    );
    return {
      posts: posts.map((post) => ({
        ...post,
        replyCount: byPost.get(post.id) ?? 0,
      })),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async findOne(id: string) {
    const post = await this.baseQuery().where('post.id = :id', { id }).getOne();

    if (!post) {
      throw new NotFoundException('Forum post not found');
    }

    await this.attachLikeCounts([post]);

    return post;
  }

  async update(id: string, dto: UpdateForumPostDto, userId: string) {
    const post = await this.posts.findOne({
      where: { id },
      relations: { author: true },
    });

    if (!post) {
      throw new NotFoundException('Forum post not found');
    }

    // Only the author can edit their own post
    if (post.author.id !== userId) {
      throw new ForbiddenException("You cannot edit another user's post");
    }

    if (dto.title !== undefined) {
      post.title = dto.title.trim();
    }

    if (dto.content !== undefined) {
      post.content = dto.content.trim();
    }

    if (dto.game !== undefined) {
      post.game = dto.game.trim() || null;
    }

    await this.posts.save(post);

    return this.findOne(id);
  }

  async remove(id: string, userId: string) {
    const post = await this.posts.findOne({
      where: { id },
      relations: { author: true },
    });

    if (!post) {
      throw new NotFoundException('Forum post not found');
    }

    // Only the author can delete their own post
    if (post.author.id !== userId) {
      throw new ForbiddenException("You cannot delete another user's post");
    }

    await this.posts.remove(post);

    return {
      message: 'Forum post deleted successfully',
    };
  }

  async likePost(postId: string, userId: string, isDislike = false) {
    const post = await this.posts.findOne({
      where: { id: postId },
      relations: { author: true },
      select: { id: true, author: { id: true } },
    });

    if (!post) {
      throw new NotFoundException('Forum post not found');
    }

    const user = await this.users.findOneBy({
      id: userId,
      eduVerified: true,
    });

    if (!user) {
      throw new ForbiddenException('A verified account is required');
    }

    await this.notifications.withActivity(this.likes.manager, async (manager, record) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(ForumPostLike)
        .values({
          post: { id: postId },
          user: { id: userId },
          isDislike,
        })
        .orUpdate(['is_dislike'], ['post_id', 'user_id'])
        .execute();
      if (!isDislike) {
        await record({
          recipientId: post.author.id,
          actorId: userId,
          postId,
          kind: 'post_like',
        });
      }
    });

    return this.getLikeCount(postId);
  }

  async unlikePost(postId: string, userId: string, isDislike = false) {
    const post = await this.posts.findOneBy({
      id: postId,
    });

    if (!post) {
      throw new NotFoundException('Forum post not found');
    }

    await this.likes
      .createQueryBuilder()
      .delete()
      .from(ForumPostLike)
      .where('post_id = :postId', { postId })
      .andWhere('user_id = :userId', { userId })
      .andWhere('is_dislike = :isDislike', { isDislike })
      .execute();

    return this.getLikeCount(postId);
  }

  async getLikeCount(postId: string) {
    const post = await this.posts.findOneBy({
      id: postId,
    });

    if (!post) {
      throw new NotFoundException('Forum post not found');
    }

    const count = (isDislike: boolean) =>
      this.likes.count({ where: { post: { id: postId }, isDislike } });
    const [likeCount, dislikeCount] = await Promise.all([count(false), count(true)]);

    return {
      postId,
      likeCount,
      dislikeCount,
    };
  }
}
