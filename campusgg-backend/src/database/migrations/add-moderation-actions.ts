import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddModerationActions1792368028000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    const reports = `${schema}.moderation_reports`;
    await runner.query(`ALTER TABLE ${reports}
      ADD COLUMN target_user_id uuid,
      ADD COLUMN action text,
      ADD COLUMN recipient_message text,
      ADD CONSTRAINT moderation_action_matches_status CHECK (
        (action IS NULL AND recipient_message IS NULL) OR
        (action IS NOT NULL AND (
          (action = 'dismiss' AND status = 'dismissed' AND recipient_message IS NULL) OR
          (action IN ('warn', 'remove') AND status = 'resolved' AND target_user_id IS NOT NULL
            AND (action = 'warn' OR type IN ('post', 'reply'))
            AND recipient_message IS NOT NULL AND length(trim(recipient_message)) BETWEEN 1 AND 2000)
        ))
      )`);

    // Capture the stable recipient while the reported content still has an author.
    const targetUser = (record: string) => `CASE ${record}.type
      WHEN 'user' THEN ${record}.target_id
      WHEN 'post' THEN (SELECT author_id FROM ${schema}.forum_posts WHERE id = ${record}.target_id)
      WHEN 'reply' THEN (SELECT author_id FROM ${schema}.forum_comments WHERE id = ${record}.target_id)
      END`;
    await runner.query(`CREATE FUNCTION ${schema}.identify_report_target() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        NEW.target_user_id := ${targetUser('NEW')};
        RETURN NEW;
      END; $$`);
    await runner.query(`CREATE TRIGGER identify_target BEFORE INSERT ON ${reports}
      FOR EACH ROW EXECUTE FUNCTION ${schema}.identify_report_target()`);
    await runner.query(
      `UPDATE ${reports} r SET target_user_id = ${targetUser('r')}`,
    );
    await runner.query(`CREATE INDEX moderation_recipient_notices ON ${reports}
      (target_user_id, reviewed_at DESC, type, id) WHERE recipient_message IS NOT NULL`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Moderation actions and notices cannot be reverted safely'),
    );
  }
}
