import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { ForumMediaKind } from './forum-media.entity';

export const MAX_VIDEO_BYTES = 24 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function detectMedia(
  bytes: Buffer,
): { kind: ForumMediaKind; mimeType: string } | undefined {
  const ascii = (start: number, end: number) =>
    bytes.toString('latin1', start, end);
  if (
    bytes.length >= 45 &&
    bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
    bytes.readUInt32BE(8) === 13 &&
    ascii(12, 16) === 'IHDR' &&
    bytes.readUInt32BE(16) > 0 &&
    bytes.readUInt32BE(20) > 0 &&
    ascii(bytes.length - 8, bytes.length - 4) === 'IEND'
  ) {
    return { kind: 'image', mimeType: 'image/png' };
  }
  if (
    bytes.length >= 16 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    bytes[3] !== 0x00 &&
    bytes[3] !== 0xff &&
    bytes.readUInt16BE(bytes.length - 2) === 0xffd9
  ) {
    return { kind: 'image', mimeType: 'image/jpeg' };
  }
  if (
    bytes.length >= 20 &&
    ascii(0, 4) === 'RIFF' &&
    bytes.readUInt32LE(4) + 8 === bytes.length &&
    ascii(8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(ascii(12, 16))
  ) {
    return { kind: 'image', mimeType: 'image/webp' };
  }
  if (bytes.length >= 16 && ascii(4, 8) === 'ftyp') {
    const boxSize = bytes.readUInt32BE(0);
    if (
      boxSize >= 16 &&
      boxSize <= Math.min(1024, bytes.length) &&
      (boxSize - 16) % 4 === 0
    ) {
      const brands = [
        'isom',
        'iso2',
        'iso4',
        'iso5',
        'iso6',
        'mp41',
        'mp42',
        'avc1',
        'M4V ',
        'dash',
      ];
      for (let i = 8; i < boxSize; i += 4) {
        if (i !== 12 && brands.includes(ascii(i, i + 4))) {
          return { kind: 'video', mimeType: 'video/mp4' };
        }
      }
    }
  }
  if (
    bytes.length >= 12 &&
    bytes.readUInt32BE(0) === 0x1a45dfa3 &&
    bytes.subarray(4, 256).includes(Buffer.from('4282847765626d', 'hex'))
  ) {
    return { kind: 'video', mimeType: 'video/webm' };
  }
}

export function validateForumMedia(bytes: Buffer | undefined) {
  if (!bytes?.length) throw new BadRequestException('Choose a file to upload.');
  if (bytes.length > MAX_VIDEO_BYTES) {
    throw new PayloadTooLargeException('Videos must be 24 MB or smaller.');
  }
  const format = detectMedia(bytes);
  if (!format) {
    throw new UnsupportedMediaTypeException(
      'Choose a JPEG, PNG, WebP, MP4 or WebM file.',
    );
  }
  if (format.kind === 'image' && bytes.length > MAX_IMAGE_BYTES) {
    throw new PayloadTooLargeException('Images must be 8 MB or smaller.');
  }
  return { ...format, bytes };
}

export function mediaByteRange(range: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const first = Number(match[1]);
  const last = Number(match[2]);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return null;
  const start = match[1] ? first : Math.max(0, size - last);
  const end = match[1] && match[2] ? Math.min(last, size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}
