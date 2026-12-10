import {
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

import { User } from '../users/user.entity';
import { ForumPostLike } from './forum-post-like.entity';
import type {
  ForumContentFormat,
  ForumMediaReferenceDto,
} from './dto/forum-post-composition.dto';

@Entity('forum_posts')
@Index('IDX_forum_posts_rank_date', ['createdAt', 'id'])
@Index('IDX_forum_posts_media', { synchronize: false })
export class ForumPost {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ length: 120 })
  title!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'bytea', nullable: true, select: false })
  image?: Buffer | null;

  @Column({ name: 'has_image', type: 'boolean', default: false })
  hasImage?: boolean;

  @Column({
    name: 'content_format',
    type: 'varchar',
    length: 8,
    default: 'plain',
  })
  contentFormat!: ForumContentFormat;

  @Column({ type: 'text', array: true, default: () => "'{}'::text[]" })
  tags!: string[];

  @Column({ name: 'link_url', type: 'varchar', length: 2048, nullable: true })
  linkUrl!: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  media!: ForumMediaReferenceDto[];

  @Column({
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  game!: string | null;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'author_id' })
  author!: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @OneToMany(() => ForumPostLike, (like) => like.post)
  likes!: ForumPostLike[];

  // Populated by our query; not stored as a column.
  likeCount?: number;
  dislikeCount?: number;
}
