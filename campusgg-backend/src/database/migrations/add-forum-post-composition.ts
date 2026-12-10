import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddForumPostComposition1792368024000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    const schema = queryRunner.connection.driver.escape(
      (queryRunner.connection.options as { schema?: string }).schema ??
        'public',
    );
    await queryRunner.query(`ALTER TABLE ${schema}.forum_posts
      ADD COLUMN IF NOT EXISTS content_format varchar(8) NOT NULL DEFAULT 'plain',
      ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS link_url varchar(2048),
      ADD COLUMN IF NOT EXISTS media jsonb NOT NULL DEFAULT '[]'::jsonb`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_forum_posts_media"
      ON ${schema}.forum_posts USING GIN (media jsonb_path_ops)`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Post attachments and formatting cannot be reverted safely'),
    );
  }
}
