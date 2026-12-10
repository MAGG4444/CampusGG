import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddForumMedia1792368023000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    await runner.query(`CREATE TABLE IF NOT EXISTS ${schema}.forum_media (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id uuid NOT NULL REFERENCES ${schema}.users(id) ON DELETE CASCADE,
      kind varchar(5) NOT NULL,
      mime_type varchar(32) NOT NULL,
      byte_size integer NOT NULL,
      bytes bytea NOT NULL,
      retained boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_forum_media_owner"
      ON ${schema}.forum_media (owner_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_forum_media_pending"
      ON ${schema}.forum_media (created_at) WHERE retained = false`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Forum media contains uploaded user files'),
    );
  }
}
