import { MigrationInterface, QueryRunner } from 'typeorm';

export class RenameDotaChannel1792368019000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await this.rename(queryRunner, 'Dota 2');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await this.rename(queryRunner, 'Dota');
  }

  private async rename(queryRunner: QueryRunner, name: string): Promise<void> {
    const schema =
      (queryRunner.connection.options as { schema?: string }).schema ?? 'public';
    const table = queryRunner.connection.driver.escape(schema);
    const result = await queryRunner.query(
      `UPDATE ${table}."forum_channels" SET name = $1 WHERE id = 'dota'`,
      [name],
    );
    if (result[1] !== 1) throw new Error('Expected the Dota channel to exist.');
  }
}
