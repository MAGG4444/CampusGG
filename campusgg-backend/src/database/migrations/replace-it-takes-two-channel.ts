import { MigrationInterface, QueryResult, QueryRunner } from 'typeorm';

export class ReplaceItTakesTwoChannel1792368018000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await this.updateChannel(queryRunner, 'stardew-valley', 'Stardew Valley');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await this.updateChannel(queryRunner, 'it-takes-two', 'It Takes Two');
  }

  private async updateChannel(
    queryRunner: QueryRunner,
    slug: string,
    name: string,
  ) {
    const schema =
      (queryRunner.connection.options as { schema?: string }).schema ??
      'public';
    const table = queryRunner.connection.driver.escape(schema);
    // Follows reference the original ID. Posts retain their original game labels.
    const result: unknown = await queryRunner.query(
      `UPDATE ${table}."forum_channels" SET slug = $1, name = $2, aliases = $3
       WHERE id = 'it-takes-two' RETURNING id`,
      [slug, name, [name.toLowerCase()]],
      true,
    );
    if (!(result instanceof QueryResult) || result.affected !== 1)
      throw new Error('Expected the seeded forum channel to exist.');
  }
}
