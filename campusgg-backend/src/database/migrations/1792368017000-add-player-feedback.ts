import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPlayerFeedback1792368017000 implements MigrationInterface {
  name = 'AddPlayerFeedback1792368017000';

  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    await runner.query(`CREATE TABLE ${schema}.player_endorsements (
      target_id uuid REFERENCES ${schema}.users(id) ON DELETE CASCADE,
      viewer_id uuid REFERENCES ${schema}.users(id) ON DELETE CASCADE,
      PRIMARY KEY (target_id, viewer_id), CHECK (viewer_id <> target_id)
    )`);
    await runner.query(`CREATE TABLE ${schema}.player_reports (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      target_id uuid NOT NULL REFERENCES ${schema}.users(id) ON DELETE CASCADE,
      reporter_id uuid NOT NULL REFERENCES ${schema}.users(id) ON DELETE CASCADE,
      reason varchar(40) NOT NULL, custom_reason text, details text,
      created_at timestamptz NOT NULL DEFAULT now(), CHECK (reporter_id <> target_id)
    )`);
  }

  down(): Promise<void> {
    return Promise.reject(new Error('Player feedback contains user data and cannot be reverted safely'));
  }
}
