import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ForumCommentLike } from './forum-comment-like.entity';
import { ForumComment } from './forum-comment.entity';
import { removeUnusedForumMedia } from './forum-media.service';
import { ForumPost } from './forum-post.entity';

export async function lockOwnedForumPost(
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

export async function removeForumPost(
  manager: EntityManager,
  id: string,
  userId: string,
) {
  const post = await lockOwnedForumPost(manager, id, userId);
  await manager.remove(post);
  if (post.media.length) {
    await removeUnusedForumMedia(
      manager,
      userId,
      post.media.map((item) => item.id),
    );
  }
}

export async function removeForumReply(
  manager: EntityManager,
  postId: string,
  commentId: string,
  userId: string,
) {
  const comments = manager.getRepository(ForumComment);
  const comment = await comments
    .createQueryBuilder('comment')
    .leftJoinAndSelect('comment.author', 'author')
    .where('comment.id = :commentId AND comment.post_id = :postId', {
      commentId,
      postId,
    })
    .setLock('pessimistic_write', undefined, ['comment'])
    .getOne();
  if (!comment || comment.deletedAt || !comment.author)
    throw new NotFoundException('Forum comment not found');
  if (comment.author.id !== userId)
    throw new ForbiddenException("You cannot delete another user's comment");
  const children = await comments.count({
    where: { parentReplyId: commentId },
  });
  const removedIds: string[] = [];
  if (children) {
    await manager
      .getRepository(ForumCommentLike)
      .delete({ comment: { id: commentId } });
    comment.content = '';
    comment.author = null;
    comment.deletedAt = new Date();
    await comments.save(comment);
  } else {
    let parentId = comment.parentReplyId;
    removedIds.push(commentId);
    await comments.remove(comment);
    while (parentId) {
      const parent = await comments
        .createQueryBuilder('comment')
        .where('comment.id = :id', { id: parentId })
        .setLock('pessimistic_write')
        .getOne();
      if (
        !parent ||
        !parent.deletedAt ||
        (await comments.count({ where: { parentReplyId: parentId } }))
      )
        break;
      parentId = parent.parentReplyId;
      removedIds.push(parent.id);
      await comments.remove(parent);
    }
  }
  return {
    message: 'Forum comment deleted successfully',
    tombstone: Boolean(children),
    removedIds,
  };
}
