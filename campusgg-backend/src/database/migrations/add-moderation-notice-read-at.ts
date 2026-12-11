import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddModerationNoticeReadAt1792368029000 implements MigrationInterface {
  private reports(runner: QueryRunner): string {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    return `${schema}.moderation_reports`;
  }

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE ${this.reports(runner)}
      ADD COLUMN recipient_read_at timestamptz
      CHECK (recipient_read_at IS NULL OR recipient_message IS NOT NULL)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(
      `ALTER TABLE ${this.reports(runner)} DROP COLUMN recipient_read_at`,
    );
  }
}
