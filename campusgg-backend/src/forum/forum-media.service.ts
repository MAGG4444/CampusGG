import {
  ForbiddenException,
  HttpStatus,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { ForumMedia } from './forum-media.entity';
import { mediaByteRange, validateForumMedia } from './forum-media-file';
import { ForumPost } from './forum-post.entity';

const PENDING_BYTE_LIMIT = 384 * 1024 * 1024;

function publishedReference(manager: EntityManager, mediaAlias: string) {
  return manager
    .createQueryBuilder()
    .subQuery()
    .select('1')
    .from(ForumPost, 'post')
    .where(
      `post.media @> jsonb_build_array(jsonb_build_object('id', ${mediaAlias}.id))`,
    )
    .getQuery();
}

// The caller owns the transaction. Publication also locks these rows before saving.
export async function removeUnusedForumMedia(
  manager: EntityManager,
  ownerId: string,
  ids: string[],
) {
  if (!ids.length) return;
  const repo = manager.getRepository(ForumMedia);
  const owned = await repo.find({
    select: { id: true },
    where: { id: In(ids), ownerId },
    order: { id: 'ASC' },
    lock: { mode: 'pessimistic_write' },
  });
  if (owned.length) {
    await repo
      .createQueryBuilder()
      .delete()
      .where({ id: In(owned.map(({ id }) => id)), ownerId })
      .andWhere(`NOT EXISTS ${publishedReference(manager, 'forum_media')}`)
      .execute();
  }
}

@Injectable()
export class ForumMediaService {
  constructor(
    @InjectRepository(ForumMedia)
    private readonly media: Repository<ForumMedia>,
  ) {}

  async upload(ownerId: string, buffer: Buffer | undefined) {
    const { kind, mimeType, bytes } = validateForumMedia(buffer);
    return this.media.manager.transaction(async (manager) => {
      // Concurrent uploads by the same account must share one quota.
      const owner = await manager.getRepository(User).findOne({
        select: { id: true },
        where: { id: ownerId, eduVerified: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!owner)
        throw new ForbiddenException(
          'Verify your account before uploading media.',
        );

      const repo = manager.getRepository(ForumMedia);
      // Expire only abandoned selections. Saving a draft or publishing retains its media.
      const expired = await repo
        .createQueryBuilder('media')
        .select('media.id')
        .where(
          "media.retained = false AND media.createdAt < now() - interval '7 days'",
        )
        .orderBy('media.createdAt', 'ASC')
        .take(32)
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .getMany();
      if (expired.length) {
        await repo
          .createQueryBuilder()
          .delete()
          .where({ id: In(expired.map(({ id }) => id)), retained: false })
          .andWhere(`NOT EXISTS ${publishedReference(manager, 'forum_media')}`)
          .execute();
      }
      const pending = await repo
        .createQueryBuilder('media')
        .select('COALESCE(SUM(media.byteSize), 0)', 'bytes')
        .where('media.ownerId = :ownerId', { ownerId })
        .andWhere(`NOT EXISTS ${publishedReference(manager, 'media')}`)
        .getRawOne<{ bytes: string }>();
      if (Number(pending?.bytes ?? 0) + bytes.length > PENDING_BYTE_LIMIT) {
        throw new PayloadTooLargeException(
          'Draft media storage is full. Remove attachments from saved drafts or publish a draft to free space.',
        );
      }
      const record = await repo.save(
        repo.create({
          ownerId,
          kind,
          mimeType,
          bytes,
          byteSize: bytes.length,
        }),
      );
      return { id: record.id, kind: record.kind };
    });
  }

  async retain(id: string, ownerId: string) {
    const result = await this.media.update({ id, ownerId }, { retained: true });
    if (!result.affected)
      throw new NotFoundException('Attachment unavailable.');
  }

  discard(id: string, ownerId: string) {
    return this.media.manager.transaction((manager) =>
      removeUnusedForumMedia(manager, ownerId, [id]),
    );
  }

  async read(id: string, range?: string, ownerId?: string) {
    const query = this.media
      .createQueryBuilder('media')
      .select(['media.id', 'media.mimeType', 'media.byteSize'])
      .where('media.id = :id', { id });
    if (ownerId) query.andWhere('media.ownerId = :ownerId', { ownerId });
    else
      query.andWhere(
        `EXISTS ${publishedReference(this.media.manager, 'media')}`,
      );
    const item = await query.getOne();
    if (!item) throw new NotFoundException('Attachment unavailable.');

    const slice =
      range === undefined ? undefined : mediaByteRange(range, item.byteSize);
    if (slice === null) {
      return {
        size: item.byteSize,
        status: HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE,
      } as const;
    }
    const data = this.media
      .createQueryBuilder('media')
      .where('media.id = :id', { id });
    if (slice) {
      data
        .select('substring(media.bytes from :start for :length)', 'bytes')
        .setParameters({
          start: slice.start + 1,
          length: slice.end - slice.start + 1,
        });
    } else {
      data.select('media.bytes', 'bytes');
    }
    const file = await data.getRawOne<{ bytes: Buffer }>();
    if (!file) throw new NotFoundException('Attachment unavailable.');
    return {
      size: item.byteSize,
      status: slice ? HttpStatus.PARTIAL_CONTENT : HttpStatus.OK,
      type: item.mimeType,
      bytes: file.bytes,
      slice,
    } as const;
  }
}
