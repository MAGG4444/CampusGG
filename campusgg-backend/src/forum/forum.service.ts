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
import { EntityManager, In, Repository } from 'typeorm';

import { User } from '../users/user.entity';
import { ForumPost } from './forum-post.entity';
import { ForumMedia } from './forum-media.entity';
import { removeUnusedForumMedia } from './forum-media.service';
import {
  ForumPostCompositionDto,
  MAX_POST_ATTACHMENTS,
} from './dto/forum-post-composition.dto';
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
        .addSelect(
          `LEFT(COALESCE(NULLIF(TRIM(post.content), ''), post.linkUrl,
          CASE WHEN jsonb_array_length(post.media) = 1 THEN '1 attachment'
               WHEN jsonb_array_length(post.media) > 1 THEN jsonb_array_length(post.media) || ' attachments'
               ELSE '' END), 240)`,
          'preview',
        )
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
        'post.contentFormat',
        'post.tags',
        'post.linkUrl',
        'post.media',
        'post.hasImage',
        'post.game',
        'post.createdAt',
        'post.updatedAt',
        'author.id',
        'author.username',
        'author.displayName',
        'author.profilePictureVersion',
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

    const counts = new Map(results.map((row) => [row.postId, row]));

    for (const post of posts) {
      const totals = counts.get(post.id);
      post.likeCount = Number(totals?.likeCount ?? 0);
      post.dislikeCount = Number(totals?.dislikeCount ?? 0);
    }
  }

  private async applyComposition(
    manager: EntityManager,
    post: ForumPost,
    dto: ForumPostCompositionDto,
    userId: string,
  ) {
    if (dto.contentFormat !== undefined) post.contentFormat = dto.contentFormat;
    if (dto.content !== undefined) {
      post.content =
        post.contentFormat === 'markdown' ? dto.content : dto.content.trim();
    }
    if (dto.tags !== undefined) post.tags = dto.tags;
    if (dto.linkUrl !== undefined) post.linkUrl = dto.linkUrl;
    if (dto.media !== undefined) {
      if (dto.media.length) {
        const uploads = await manager
          .getRepository(ForumMedia)
          .createQueryBuilder('upload')
          .select(['upload.id', 'upload.kind'])
          .where({ id: In(dto.media.map((item) => item.id)), ownerId: userId })
          .orderBy('upload.id', 'ASC')
          .setLock('pessimistic_write')
          .getMany();
        const kinds = new Map(
          uploads.map((upload) => [upload.id, upload.kind]),
        );
        if (dto.media.some((item) => kinds.get(item.id) !== item.kind)) {
          throw new BadRequestException(
            'An attachment is unavailable. Remove or replace it before publishing.',
          );
        }
        await manager.update(
          ForumMedia,
          { id: In(uploads.map((item) => item.id)), retained: false },
          { retained: true },
        );
      }
      post.media = dto.media.map(({ id, kind }) => ({ id, kind }));
      post.hasImage = post.media.some(({ kind }) => kind === 'image');
      post.image = null;
    }
    if (
      !post.content.trim() &&
      !post.linkUrl &&
      !post.media.length &&
      !post.hasImage
    ) {
      throw new BadRequestException('Add body text, a link, or an attachment.');
    }
  }

  async getPostImage(id: string) {
    const image = await this.posts
      .createQueryBuilder('post')
      .leftJoin(
        ForumMedia,
        'attachment',
        `attachment.id = (jsonb_path_query_first(post.media, '$[*] ? (@.kind == "image")')->>'id')::uuid`,
      )
      .select('COALESCE(attachment.bytes, post.image)', 'bytes')
      .addSelect("COALESCE(attachment.mime_type, 'image/png')", 'mimeType')
      .where('post.id = :id AND post.has_image = true', { id })
      .getRawOne<{ bytes: Buffer | null; mimeType: string }>();
    if (!image?.bytes) throw new NotFoundException('Post image not found');
    return { bytes: image.bytes, mimeType: image.mimeType };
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
    const saved = await this.posts.manager.transaction(async (manager) => {
      const post = manager.create(ForumPost, {
        title: dto.title.trim(),
        game: channel.name,
        author,
        content: '',
        contentFormat: 'plain',
        tags: [],
        linkUrl: null,
        media: [],
      });
      let composition: ForumPostCompositionDto = dto;
      if (image !== undefined) {
        const media = dto.media ?? [];
        if (media.length >= MAX_POST_ATTACHMENTS) {
          throw new BadRequestException(
            `Attach at most ${MAX_POST_ATTACHMENTS} files.`,
          );
        }
        const bytes = encodePostImage(image);
        const attachment = await manager.save(ForumMedia, {
          ownerId: userId,
          kind: 'image',
          mimeType: 'image/png',
          byteSize: bytes.length,
          bytes,
          retained: true,
        });
        composition = {
          ...dto,
          media: [{ id: attachment.id, kind: 'image' }, ...media],
        };
      }
      await this.applyComposition(manager, post, composition, userId);
      return manager.save(post);
    });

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

  private async lockOwnedPost(
    manager: EntityManager,
    id: string,
    userId: string,
  ) {
    const post = await manager
      .getRepository(ForumPost)
      .createQueryBuilder('post')
      .innerJoin('post.author', 'author')
      .addSelect('author.id')
      .where('post.id = :id', { id })
      .setLock('pessimistic_write', undefined, ['post'])
      .getOne();
    if (!post) throw new NotFoundException('Forum post not found');
    if (post.author.id !== userId) {
      throw new ForbiddenException('Only the author can change this post.');
    }
    return post;
  }

  async update(id: string, dto: UpdateForumPostDto, userId: string) {
    await this.posts.manager.transaction(async (manager) => {
      const post = await this.lockOwnedPost(manager, id, userId);
      const oldMedia = post.media;
      if (dto.title !== undefined) post.title = dto.title.trim();
      if (dto.game !== undefined) post.game = dto.game?.trim() || null;
      await this.applyComposition(manager, post, dto, userId);
      await manager.save(post);
      if (dto.media !== undefined) {
        const retained = new Set(post.media.map((item) => item.id));
        const removed = oldMedia
          .map((item) => item.id)
          .filter((mediaId) => !retained.has(mediaId));
        if (removed.length)
          await removeUnusedForumMedia(manager, userId, removed);
      }
    });
    return this.findOne(id);
  }

  async remove(id: string, userId: string) {
    await this.posts.manager.transaction(async (manager) => {
      const post = await this.lockOwnedPost(manager, id, userId);
      await manager.remove(post);
      if (post.media.length) {
        await removeUnusedForumMedia(
          manager,
          userId,
          post.media.map((item) => item.id),
        );
      }
    });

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

    await this.notifications.withActivity(
      this.likes.manager,
      async (manager, record) => {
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
      },
    );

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
    const [likeCount, dislikeCount] = await Promise.all([
      count(false),
      count(true),
    ]);

    return {
      postId,
      likeCount,
      dislikeCount,
    };
  }
}
