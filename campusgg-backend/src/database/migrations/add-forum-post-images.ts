import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddForumPostImages1792368023000 implements MigrationInterface {
  name = 'AddForumPostImages1792368023000';
  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    await runner.query(`ALTER TABLE ${schema}."forum_posts"
      ADD COLUMN IF NOT EXISTS "image" bytea,
      ADD COLUMN IF NOT EXISTS "has_image" boolean NOT NULL DEFAULT false`);
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error('Post images contain user data. Use a reviewed recovery plan.'),
    );
  }
}
