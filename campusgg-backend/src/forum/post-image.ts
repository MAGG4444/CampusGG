import { BadRequestException } from '@nestjs/common';
import { deflateSync } from 'node:zlib';

export const MAX_IMAGE_SIDE = 480;
export const MAX_IMAGE_UPLOAD_BYTES = 8 + MAX_IMAGE_SIDE * MAX_IMAGE_SIDE * 4;

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(name: string, data: Buffer): Buffer {
  const type = Buffer.from(name, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([type, data])));
  return Buffer.concat([length, type, data, crc]);
}

// Only raw RGBA pixels are accepted, never original files or arbitrary SVG/HTML.
// First eight bytes contain unsigned big-endian width and height.
export function encodePostImage(bytes: Buffer): Buffer {
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length < 12 ||
    bytes.length > MAX_IMAGE_UPLOAD_BYTES
  ) {
    throw new BadRequestException('Invalid or oversized image.');
  }
  const width = bytes.readUInt32BE(0),
    height = bytes.readUInt32BE(4);
  if (
    width < 1 ||
    height < 1 ||
    width > MAX_IMAGE_SIDE ||
    height > MAX_IMAGE_SIDE ||
    bytes.length !== 8 + width * height * 4
  ) {
    throw new BadRequestException('Invalid image dimensions or pixels.');
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const stride = width * 4;
  const rows = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++)
    bytes.copy(
      rows,
      y * (stride + 1) + 1,
      8 + y * stride,
      8 + (y + 1) * stride,
    );
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
