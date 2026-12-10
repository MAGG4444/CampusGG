import { EntityManager } from 'typeorm';

/** Run before removing forum content, while its authorship can still be traced. */
export async function redactDeletedAccountModeration(
  manager: EntityManager,
  userId: string,
  username: string,
): Promise<void> {
  const schema = manager.connection.driver.escape(
    (manager.connection.options as { schema?: string }).schema ?? 'public',
  );
  const reports = `${schema}.moderation_reports`;
  const [tables] = await manager.query<{ reports: string | null }[]>(
    'SELECT to_regclass($1) AS reports',
    [reports],
  );
  if (!tables.reports) return;

  // Another player's case may contain the departing player's post title or parent reply.
  await manager.query(
    `UPDATE ${reports} SET post_title = NULL WHERE post_title IS NOT NULL AND post_id IN (
      SELECT id FROM ${schema}.forum_posts WHERE author_id = $1
      UNION SELECT target_id FROM ${reports} WHERE type = 'post' AND target_user_id = $1
    )`,
    [userId],
  );
  await manager.query(
    `UPDATE ${reports} SET parent_content = NULL
      WHERE type = 'reply' AND parent_content IS NOT NULL AND target_id IN (
        SELECT id FROM ${schema}.forum_comments WHERE parent_reply_id IN (
          SELECT id FROM ${schema}.forum_comments WHERE author_id = $1
          UNION SELECT target_id FROM ${reports} WHERE type = 'reply' AND target_user_id = $1
        )
      )`,
    [userId],
  );

  await manager.query(
    `DELETE FROM ${reports} WHERE target_user_id = $1 OR (type = 'user' AND target_id = $1)`,
    [userId],
  );
  // Historical submissions store only the reporter's username. Keep the category
  // and the other player's decision, but discard the reporter's identifying fields.
  await manager.query(
    `UPDATE ${reports} SET reporter_username = '', custom_reason = NULL, details = NULL
      WHERE reporter_username = $1`,
    [username],
  );
  // Reviewed cases require a non-null reviewer. Remove the account link while
  // preserving the official decision and response already sent to another player.
  await manager.query(
    `UPDATE ${reports} SET reviewer_id = gen_random_uuid(), reviewer_username = '[Deleted User]'
      WHERE reviewer_id = $1`,
    [userId],
  );
  await manager.query(
    `UPDATE ${reports} SET appeal_reviewer_id = gen_random_uuid(), appeal_reviewer_username = '[Deleted User]'
      WHERE appeal_reviewer_id = $1`,
    [userId],
  );
}
