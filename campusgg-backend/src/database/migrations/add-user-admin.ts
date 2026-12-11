import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserAdmin1792368026000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    await runner.query(`ALTER TABLE ${schema}.users
      ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false`);
  }

  async down(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    await runner.query(`ALTER TABLE ${schema}.users DROP COLUMN is_admin`);
  }
}
