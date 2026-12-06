import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLobbyInvitations1792368016000 implements MigrationInterface {
  name = 'AddLobbyInvitations1792368016000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const schema =
      (queryRunner.connection.options as { schema?: string }).schema ??
      'public';
    const table =
      queryRunner.connection.driver.escape(schema) + '."direct_messages"';
    await queryRunner.query(
      `ALTER TABLE ${table} ADD COLUMN "invite_lobby_id" uuid, ADD COLUMN "invite_accepted_at" timestamptz`,
    );
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Invitation history may contain user data. Use a reviewed backup and recovery plan.',
      ),
    );
  }
}
