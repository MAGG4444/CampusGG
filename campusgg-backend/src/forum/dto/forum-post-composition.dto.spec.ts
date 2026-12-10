import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateForumPostDto } from './create-forum-post.dto';

describe('forum post composition', () => {
  const base = { title: 'Party recap', channelSlug: 'valorant', content: 'gg' };
  const image = { id: '7cb68710-1720-44be-8b3d-3a5d004841ed', kind: 'image' };

  it('normalizes tags and allows clearing a link', async () => {
    const post = plainToInstance(CreateForumPostDto, {
      ...base,
      tags: [' Clip ', 'Ranked'],
      linkUrl: ' ',
    });
    expect(await validate(post)).toHaveLength(0);
    expect(post.tags).toEqual(['Clip', 'Ranked']);
    expect(post.linkUrl).toBeNull();
  });

  it.each([
    { tags: ['Ranked', ' ranked '] },
    { tags: [' '] },
    { tags: Array.from({ length: 6 }, (_, i) => String(i)) },
    { tags: ['x'.repeat(25)] },
    { linkUrl: 'ftp://example.org/file' },
    { contentFormat: 'html' },
    { media: [null] },
    { media: [{ id: 'invalid', kind: 'image' }] },
    { media: [{ id: '7cb68710-1720-44be-8b3d-3a5d004841ed', kind: 'audio' }] },
    { media: [{ ...image, placement: 'sidebar' }] },
    { media: [{ ...image, placement: null }] },
    { media: [image, { ...image, placement: 'body' }] },
    {
      media: Array.from({ length: 5 }, (_, i) => ({
        ...image,
        id: image.id.slice(0, -1) + i,
        ...(i % 2 === 0 ? { placement: 'body' } : {}),
      })),
    },
  ])('rejects invalid composition fields %j', async (input) => {
    const post = plainToInstance(CreateForumPostDto, { ...base, ...input });
    expect((await validate(post)).length).toBeGreaterThan(0);
  });
});
