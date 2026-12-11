import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddModerationAppeals1792368030000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    const reports = `${schema}.moderation_reports`;
    await runner.query(`ALTER TABLE ${reports}
      ADD COLUMN appeal_status text,
      ADD COLUMN appeal_reason text,
      ADD COLUMN appeal_submitted_at timestamptz,
      ADD COLUMN appeal_response text,
      ADD COLUMN appeal_reviewed_at timestamptz,
      ADD COLUMN appeal_reviewer_id uuid,
      ADD COLUMN appeal_reviewer_username text,
      ADD CONSTRAINT moderation_appeal_state CHECK (
        CASE WHEN appeal_status IS NULL THEN
          appeal_reason IS NULL AND appeal_submitted_at IS NULL AND appeal_response IS NULL AND
          appeal_reviewed_at IS NULL AND appeal_reviewer_id IS NULL AND appeal_reviewer_username IS NULL
        ELSE
          action IS NOT NULL AND action IN ('warn', 'remove') AND recipient_message IS NOT NULL AND
          appeal_reason IS NOT NULL AND length(trim(appeal_reason)) BETWEEN 1 AND 2000 AND appeal_submitted_at IS NOT NULL AND
          CASE WHEN appeal_status = 'pending' THEN
            appeal_response IS NULL AND appeal_reviewed_at IS NULL AND appeal_reviewer_id IS NULL AND appeal_reviewer_username IS NULL
          ELSE
            appeal_status IN ('upheld', 'overturned') AND appeal_response IS NOT NULL AND
            length(trim(appeal_response)) BETWEEN 1 AND 2000 AND appeal_reviewed_at IS NOT NULL AND
            appeal_reviewer_id IS NOT NULL AND appeal_reviewer_id <> target_user_id AND appeal_reviewer_username IS NOT NULL
          END
        END
      )`);
    await runner.query(`CREATE INDEX moderation_appeals_pending ON ${reports}
      (appeal_submitted_at, type, id) WHERE appeal_status = 'pending'`);
    await runner.query(`CREATE INDEX moderation_appeals_reviewed ON ${reports}
      (appeal_reviewed_at DESC, type, id) WHERE appeal_reviewed_at IS NOT NULL`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Appeals and review decisions cannot be reverted safely'),
    );
  }
}
