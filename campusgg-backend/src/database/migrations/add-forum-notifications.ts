import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddForumNotifications1792368022000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    const table = `${schema}.forum_notifications`;
    await runner.query(`CREATE TABLE ${table} (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      recipient_id uuid NOT NULL REFERENCES ${schema}.users(id) ON DELETE CASCADE,
      actor_id uuid NOT NULL REFERENCES ${schema}.users(id) ON DELETE CASCADE,
      post_id uuid NOT NULL REFERENCES ${schema}.forum_posts(id) ON DELETE CASCADE,
      comment_id uuid REFERENCES ${schema}.forum_comments(id) ON DELETE CASCADE,
      kind varchar(16) NOT NULL,
      read_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE INDEX "IDX_forum_notifications_inbox"
      ON ${table} (recipient_id, created_at, id)`);
    await runner.query(`CREATE INDEX "IDX_forum_notifications_unread"
      ON ${table} (recipient_id) WHERE read_at IS NULL`);
    await runner.query(`CREATE UNIQUE INDEX "UQ_forum_notifications_post"
      ON ${table} (recipient_id, actor_id, kind, post_id) WHERE comment_id IS NULL`);
    await runner.query(`CREATE UNIQUE INDEX "UQ_forum_notifications_comment"
      ON ${table} (recipient_id, actor_id, kind, comment_id) WHERE comment_id IS NOT NULL`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Forum notifications contain user activity and read history'),
    );
  }
}
