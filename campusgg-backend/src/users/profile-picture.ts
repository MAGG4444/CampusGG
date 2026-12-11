import { BadRequestException } from '@nestjs/common';
import { deflateSync } from 'node:zlib';

export const AVATAR_SIZE = 128;
const PIXEL_BYTES = AVATAR_SIZE * AVATAR_SIZE * 4;
const BASE64_SIZE = Math.ceil(PIXEL_BYTES / 3) * 4;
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
export function encodeAvatarPng(value: string): Buffer {
  if (typeof value !== 'string' || value.length !== BASE64_SIZE || !/^[A-Za-z0-9+/]+={0,2}$/.test(value))
    throw new BadRequestException('Invalid profile picture pixels.');
  const pixels = Buffer.from(value, 'base64');
  if (pixels.length !== PIXEL_BYTES || pixels.toString('base64') !== value)
    throw new BadRequestException('Invalid profile picture pixels.');
  const header = Buffer.alloc(13);
  header.writeUInt32BE(AVATAR_SIZE, 0);
  header.writeUInt32BE(AVATAR_SIZE, 4);
  header[8] = 8; header[9] = 6; // RGBA, 8 bits per channel
  const stride = AVATAR_SIZE * 4;
  const rows = Buffer.alloc((stride + 1) * AVATAR_SIZE);
  for (let y = 0; y < AVATAR_SIZE; y++) pixels.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
