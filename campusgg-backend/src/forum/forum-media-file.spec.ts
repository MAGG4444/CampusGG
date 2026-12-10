import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import {
  MAX_VIDEO_BYTES,
  mediaByteRange,
  validateForumMedia,
} from './forum-media-file';

describe('forum media uploads', () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0u0AAAAASUVORK5CYII=',
    'base64',
  );

  it('detects supported formats from the file contents', () => {
    const webp = Buffer.from(
      '5249464616000000574542505650384c090000002f000000008888080000',
      'hex',
    );
    const jpeg = Buffer.from(
      'ffd8ffe000104a46494600010100000100010000ffd9',
      'hex',
    );
    const mp4 = Buffer.from(
      '000000186674797069736f6d0000020069736f6d6d703431',
      'hex',
    );
    const webm = Buffer.from('1a45dfa39f428681014282847765626d', 'hex');
    for (const [bytes, mimeType] of [
      [png, 'image/png'],
      [webp, 'image/webp'],
      [jpeg, 'image/jpeg'],
      [mp4, 'video/mp4'],
      [webm, 'video/webm'],
    ] as const) {
      expect(validateForumMedia(bytes)).toMatchObject({ mimeType, bytes });
    }
  });

  it('rejects empty, active or truncated files', () => {
    expect(() => validateForumMedia(undefined)).toThrow(BadRequestException);
    for (const bytes of [
      Buffer.from('<svg></svg>'),
      Buffer.from('fake.jpg'),
      png.subarray(0, 20),
    ]) {
      expect(() => validateForumMedia(bytes)).toThrow(
        UnsupportedMediaTypeException,
      );
    }
  });

  it('applies separate size limits to videos and images', () => {
    expect(() => validateForumMedia(Buffer.alloc(MAX_VIDEO_BYTES + 1))).toThrow(
      PayloadTooLargeException,
    );
    const largePng = Buffer.concat([
      png.subarray(0, 33),
      Buffer.alloc(8 * 1024 * 1024),
      png.subarray(33),
    ]);
    expect(() => validateForumMedia(largePng)).toThrow(
      PayloadTooLargeException,
    );
  });
});

describe('forum media byte ranges', () => {
  it('serves bounded, suffix and open-ended ranges for playback', () => {
    expect(mediaByteRange('bytes=4-7', 20)).toEqual({ start: 4, end: 7 });
    expect(mediaByteRange('bytes=13-', 20)).toEqual({ start: 13, end: 19 });
    expect(mediaByteRange('bytes=-3', 20)).toEqual({ start: 17, end: 19 });
    expect(mediaByteRange('bytes=5-50', 20)).toEqual({ start: 5, end: 19 });
  });

  it('rejects invalid or unsatisfiable ranges', () => {
    for (const value of [
      'bytes=20-',
      'bytes=3-2',
      'bytes=-0',
      'bytes=-',
      'bytes=2-3,5-6',
      'foo',
    ]) {
      expect(mediaByteRange(value, 20)).toBeNull();
    }
  });
});
