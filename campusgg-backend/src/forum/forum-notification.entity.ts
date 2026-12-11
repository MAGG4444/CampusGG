import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { ForumComment } from './forum-comment.entity';
import { ForumPost } from './forum-post.entity';

export type ForumNotificationKind =
  | 'post_like'
  | 'reply_like'
  | 'post_reply'
  | 'reply_reply'
  | 'post_follow';

@Entity('forum_notifications')
@Index('IDX_forum_notifications_inbox', ['recipient', 'createdAt', 'id'])
@Index('IDX_forum_notifications_unread', ['recipient'], {
  where: 'read_at IS NULL',
})
@Index('UQ_forum_notifications_post', ['recipient', 'actor', 'kind', 'post'], {
  unique: true,
  where: 'comment_id IS NULL',
})
@Index(
  'UQ_forum_notifications_comment',
  ['recipient', 'actor', 'kind', 'comment'],
  {
    unique: true,
    where: 'comment_id IS NOT NULL',
  },
)
export class ForumNotification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipient_id' })
  recipient!: User;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'actor_id' })
  actor!: User;

  @ManyToOne(() => ForumPost, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'post_id' })
  post!: ForumPost;

  @ManyToOne(() => ForumComment, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'comment_id' })
  comment!: ForumComment | null;

  @Column({ type: 'varchar', length: 16 })
  kind!: ForumNotificationKind;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
