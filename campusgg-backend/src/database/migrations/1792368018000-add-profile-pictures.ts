import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProfilePictures1792368018000 implements MigrationInterface {
  name = 'AddProfilePictures1792368018000';
  async up(queryRunner: QueryRunner): Promise<void> {
    const schema = (queryRunner.connection.options as { schema?: string }).schema ?? 'public';
    const table = queryRunner.connection.driver.escape(schema) + '."users"';
    await queryRunner.query(`ALTER TABLE ${table} ADD COLUMN "profile_picture" bytea, ADD COLUMN "profile_picture_version" uuid`);
  }
  down(): Promise<void> {
    return Promise.reject(new Error('Profile pictures may contain user data. Use a reviewed recovery plan.'));
  }
}
