import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import type { SelectQueryBuilder } from 'typeorm';
import { DirectMessageEvents } from '../direct-messages/direct-message-events';
import { ForumNotification } from './forum-notification.entity';
import type { ForumNotificationKind } from './forum-notification.entity';
import { forumReplyPreview } from './forum-reply-preview';

interface ForumActivity {
  recipientId?: string;
  actorId: string;
  postId: string;
  commentId?: string;
  kind: ForumNotificationKind;
}

interface InboxRow {
  id: string;
  kind: ForumNotificationKind;
  readAt: Date | null;
  createdAt: Date;
  username: string;
  displayName: string | null;
  postId: string;
  postTitle: string;
  replyId: string | null;
  replyContent: string | null;
}

async function recordForumActivity(
  manager: EntityManager,
  { recipientId, actorId, postId, commentId, kind }: ForumActivity,
): Promise<{ recipientId: string; id: string } | undefined> {
  if (!recipientId || recipientId === actorId) return;
  const result = await manager
    .createQueryBuilder()
    .insert()
    .into(ForumNotification)
    .values({
      recipient: { id: recipientId },
      actor: { id: actorId },
      post: { id: postId },
      comment: commentId ? { id: commentId } : null,
      kind,
    })
    .orIgnore()
    .returning('id')
    .execute();
  const row: unknown = Array.isArray(result.raw) ? result.raw[0] : undefined;
  if (
    row &&
    typeof row === 'object' &&
    'id' in row &&
    typeof row.id === 'string'
  ) {
    return { recipientId, id: row.id };
  }
}

function toInboxItem({
  username,
  displayName,
  replyContent,
  ...row
}: InboxRow) {
  return {
    ...row,
    actorName: displayName || username,
    replyPreview: forumReplyPreview(replyContent),
  };
}

const PAGE_SIZE = 20;

export const forumNotificationCategories = {
  likes: ['post_like', 'reply_like'],
  replies: ['post_reply', 'reply_reply'],
  follows: ['post_follow'],
} satisfies Record<string, ForumNotificationKind[]>;

export type ForumNotificationCategory =
  keyof typeof forumNotificationCategories;

@Injectable()
export class ForumNotificationsService {
  constructor(
    @InjectRepository(ForumNotification)
    private readonly notifications: Repository<ForumNotification>,
    private readonly events: DirectMessageEvents,
  ) {}

  async withActivity<Result>(
    manager: EntityManager,
    work: (
      transaction: EntityManager,
      record: (activity: ForumActivity) => Promise<void>,
    ) => Promise<Result>,
  ): Promise<Result> {
    const notifications: Array<{ recipientId: string; id: string }> = [];
    const result = await manager.transaction((transaction) =>
      work(transaction, async (activity) => {
        const notification = await recordForumActivity(transaction, activity);
        if (notification) notifications.push(notification);
      }),
    );
    // The inbox can now read the committed notification.
    for (const { recipientId, id } of notifications) {
      this.events.publishForumNotifications(recipientId, id);
    }
    return result;
  }

  private inbox(recipientId: string) {
    return this.notifications
      .createQueryBuilder('notification')
      .leftJoin('notification.comment', 'comment')
      .where('notification.recipient_id = :recipientId', { recipientId })
      .andWhere('comment.deleted_at IS NULL');
  }

  private itemQuery(query: SelectQueryBuilder<ForumNotification>) {
    return query
      .innerJoin('notification.actor', 'actor')
      .innerJoin('notification.post', 'post')
      .select('notification.id', 'id')
      .addSelect('notification.kind', 'kind')
      .addSelect('notification.readAt', 'readAt')
      .addSelect('notification.createdAt', 'createdAt')
      .addSelect('actor.username', 'username')
      .addSelect('actor.displayName', 'displayName')
      .addSelect('post.id', 'postId')
      .addSelect('post.title', 'postTitle')
      .addSelect('comment.id', 'replyId')
      .addSelect('comment.content', 'replyContent');
  }

  async get(recipientId: string, id: string) {
    const row = await this.itemQuery(this.inbox(recipientId))
      .andWhere('notification.id = :id', { id })
      .getRawOne<InboxRow>();
    if (!row) throw new NotFoundException('Notification not found');
    return toInboxItem(row);
  }

  async list(
    recipientId: string,
    before?: string,
    category?: ForumNotificationCategory,
  ) {
    const inbox = this.inbox(recipientId);
    const page = inbox.clone();
    if (category) {
      page.andWhere('notification.kind IN (:...kinds)', {
        kinds: forumNotificationCategories[category],
      });
    }
    if (before) {
      const cursor = page
        .subQuery()
        .select('previous.created_at, previous.id')
        .from(ForumNotification, 'previous')
        .where('previous.id = :before AND previous.recipient_id = :recipientId')
        .getQuery();
      page.andWhere(`(notification.created_at, notification.id) < ${cursor}`, {
        before,
      });
    }
    const [rows, unread] = await Promise.all([
      this.itemQuery(page)
        .orderBy('notification.createdAt', 'DESC')
        .addOrderBy('notification.id', 'DESC')
        .limit(PAGE_SIZE + 1)
        .getRawMany<InboxRow>(),
      inbox
        .andWhere('notification.read_at IS NULL')
        .select('notification.kind', 'kind')
        .addSelect('COUNT(*)', 'count')
        .groupBy('notification.kind')
        .getRawMany<{ kind: ForumNotificationKind; count: string }>(),
    ]);
    const items = rows.slice(0, PAGE_SIZE).map(toInboxItem);
    const unreadByCategory = { likes: 0, replies: 0, follows: 0 };
    for (const [category, kinds] of Object.entries(
      forumNotificationCategories,
    )) {
      unreadByCategory[category as ForumNotificationCategory] = unread.reduce(
        (total, row) =>
          total +
          (kinds.some((kind) => kind === row.kind) ? Number(row.count) : 0),
        0,
      );
    }
    return {
      items,
      unreadCount: unread.reduce((total, row) => total + Number(row.count), 0),
      unreadByCategory,
      nextCursor: rows.length > PAGE_SIZE ? (items.at(-1)?.id ?? null) : null,
    };
  }

  async markRead(recipientId: string, id?: string) {
    await this.notifications.update(
      {
        recipient: { id: recipientId },
        readAt: IsNull(),
        ...(id ? { id } : {}),
      },
      { readAt: new Date() },
    );
  }
}
