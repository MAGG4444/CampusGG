import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCommentDislikes1792368021000 implements MigrationInterface {
  private table(runner: QueryRunner) {
    const schema = (runner.connection.options as { schema?: string }).schema ?? 'public';
    return runner.connection.driver.escape(schema) + '."forum_comment_likes"';
  }

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE ${this.table(runner)} ADD COLUMN IF NOT EXISTS is_dislike boolean NOT NULL DEFAULT false`);
  }

  async down(runner: QueryRunner): Promise<void> {
    const table = this.table(runner);
    await runner.query(`DELETE FROM ${table} WHERE is_dislike`);
    await runner.query(`ALTER TABLE ${table} DROP COLUMN is_dislike`);
  }
}
