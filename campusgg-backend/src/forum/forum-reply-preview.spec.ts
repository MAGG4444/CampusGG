import { forumReplyPreview } from './forum-reply-preview';

describe('forum notification reply previews', () => {
  it('keeps a short reply and collapses newlines and repeated whitespace', () => {
    expect(forumReplyPreview('  Thanks!\r\n See\t you soon.  ')).toBe(
      'Thanks! See you soon.',
    );
  });

  it('omits embedded media before taking the excerpt and keeps normal link labels', () => {
    const image =
      '![Screenshot](https://example.org/' + 'x'.repeat(160) + '(1).png)';
    expect(
      forumReplyPreview(
        image +
          ' Join [the squad](https://example.org/squad) <video src="movie.mp4">Video fallback</video> tonight.',
      ),
    ).toBe('Join the squad tonight.');
    expect(
      forumReplyPreview(
        '[![Poster](cover.png)](movie.mp4)\nhttps://example.org/media?id=1',
      ),
    ).toBeNull();
  });

  it.each([
    '<picture><source srcset="map.webp"><img src="map.png"></picture>',
    '<img alt="Map > ridge" src="data:image/png;base64,AAAA"/>',
    '![Poster][poster]\n[poster]: https://example.org/map',
    '/api/forum/media/12345',
    'data:image/png;base64,AAAA',
    null,
    ' \n  ',
  ])('omits the preview when there is no readable reply text', (content) => {
    expect(forumReplyPreview(content)).toBeNull();
  });

  it('truncates only long excerpts and keeps emoji sequences intact', () => {
    const family = '👨‍👩‍👧';
    expect(forumReplyPreview(family.repeat(100))).toBe(family.repeat(100));
    expect(forumReplyPreview(family.repeat(101))).toBe(family.repeat(99) + '…');
  });
});
