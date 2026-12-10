import { MigrationInterface, QueryRunner } from 'typeorm';

export class MigratePostImagesToMedia1792368025000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const schema = runner.connection.driver.escape(
      (runner.connection.options as { schema?: string }).schema ?? 'public',
    );
    // Move each published PNG and its gallery reference together, preserving its owner and bytes.
    await runner.query(`WITH source AS (
      SELECT id AS post_id, author_id, created_at, gen_random_uuid() AS media_id
      FROM ${schema}.forum_posts WHERE image IS NOT NULL AND has_image
    ), uploaded AS (
      INSERT INTO ${schema}.forum_media (id, owner_id, kind, mime_type, byte_size, bytes, retained, created_at)
      SELECT s.media_id, s.author_id, 'image', 'image/png', octet_length(p.image), p.image, true, s.created_at
      FROM source s JOIN ${schema}.forum_posts p ON p.id = s.post_id
      RETURNING id
    )
    UPDATE ${schema}.forum_posts p
    SET media = jsonb_build_array(jsonb_build_object('id', s.media_id, 'kind', 'image')) || p.media,
        image = NULL
    FROM source s JOIN uploaded u ON s.media_id = u.id
    WHERE p.id = s.post_id`);
    await runner.query(`UPDATE ${schema}.forum_posts SET has_image = true
      WHERE NOT has_image AND media @> '[{"kind":"image"}]'::jsonb`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Forum galleries can contain multiple published images.'),
    );
  }
}
