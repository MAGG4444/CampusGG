import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReportModeration1792368027000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    const reports = `${schema}.moderation_reports`;
    // Keep the submitted evidence even if the original content is edited or deleted.
    await runner.query(`CREATE TABLE ${reports} (
      type text NOT NULL CHECK (type IN ('user', 'post', 'reply')),
      id uuid NOT NULL,
      created_at timestamptz NOT NULL,
      reason text NOT NULL,
      custom_reason text,
      details text,
      reporter_username text NOT NULL,
      target_id uuid NOT NULL,
      target_name text,
      content text,
      post_id uuid,
      post_title text,
      parent_content text,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
      reviewed_at timestamptz,
      reviewer_id uuid,
      reviewer_username text,
      review_note text,
      PRIMARY KEY (type, id),
      CHECK (CASE WHEN status = 'pending' THEN
        reviewed_at IS NULL AND reviewer_id IS NULL AND reviewer_username IS NULL AND review_note IS NULL
      ELSE
        reviewed_at IS NOT NULL AND reviewer_id IS NOT NULL AND reviewer_username IS NOT NULL AND review_note IS NOT NULL
      END)
    )`);
    await runner.query(
      `CREATE INDEX moderation_reports_queue ON ${reports} (status, created_at DESC, type, id)`,
    );

    const player = `SELECT 'user', r.id, r.created_at, r.reason, r.custom_reason, r.details,
        reporter.username, target.id, target.username, target.bio, NULL, NULL, NULL
      FROM ${schema}.player_reports r
      JOIN ${schema}.users reporter ON reporter.id = r.reporter_id
      JOIN ${schema}.users target ON target.id = r.target_id`;
    const forum = `SELECT CASE WHEN r.comment_id IS NULL THEN 'post' ELSE 'reply' END,
        r.id, r.created_at, r.reason, r.custom_reason, r.details, reporter.username,
        COALESCE(r.comment_id, r.post_id), author.username,
        CASE WHEN r.comment_id IS NULL THEN post.content WHEN reply.deleted_at IS NULL THEN reply.content END,
        post.id, post.title, CASE WHEN parent.deleted_at IS NULL THEN parent.content END
      FROM ${schema}.forum_reports r
      JOIN ${schema}.users reporter ON reporter.id = r.reporter_id
      JOIN ${schema}.forum_posts post ON post.id = r.post_id
      LEFT JOIN ${schema}.forum_comments reply ON reply.id = r.comment_id
      LEFT JOIN ${schema}.forum_comments parent ON parent.id = reply.parent_reply_id
      LEFT JOIN ${schema}.users author ON author.id = CASE WHEN r.comment_id IS NULL THEN post.author_id ELSE reply.author_id END`;
    const insert = `INSERT INTO ${reports} (type, id, created_at, reason, custom_reason, details,
      reporter_username, target_id, target_name, content, post_id, post_title, parent_content)`;

    // The same projection serves the one-time backfill and each subsequent report.
    for (const [source, projection] of [
      ['player_reports', player],
      ['forum_reports', forum],
    ]) {
      const capture = `${schema}.capture_${source}_for_review`;
      await runner.query(`CREATE FUNCTION ${capture}() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          ${insert} ${projection} WHERE r.id = NEW.id;
          RETURN NEW;
        END; $$`);
      await runner.query(`CREATE TRIGGER capture_report AFTER INSERT ON ${schema}.${source}
        FOR EACH ROW EXECUTE FUNCTION ${capture}()`);
      await runner.query(`${insert} ${projection}`);
    }
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Moderation evidence and review decisions cannot be reverted safely',
      ),
    );
  }
}
