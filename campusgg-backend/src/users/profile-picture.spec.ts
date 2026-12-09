import { BadRequestException } from '@nestjs/common';
import { inflateSync } from 'node:zlib';
import { AVATAR_SIZE, encodeAvatarPng } from './profile-picture';

describe('profile picture encoding', () => {
  it('encodes only fixed-size pixels as a PNG', () => {
    const raw = Buffer.alloc(AVATAR_SIZE * AVATAR_SIZE * 4, 255);
    const png = encodeAvatarPng(raw.toString('base64'));
    expect([...png.subarray(0, 8)]).toEqual([137,80,78,71,13,10,26,10]);
    expect(png.readUInt32BE(16)).toBe(AVATAR_SIZE);
    expect(png.readUInt32BE(20)).toBe(AVATAR_SIZE);
    const length = png.readUInt32BE(33);
    const rows = inflateSync(png.subarray(41, 41 + length));
    expect(rows.length).toBe((AVATAR_SIZE * 4 + 1) * AVATAR_SIZE);
    expect(rows[0]).toBe(0);
    expect(rows.subarray(1, 1 + AVATAR_SIZE * 4)).toEqual(raw.subarray(0, AVATAR_SIZE * 4));
  });
  it('rejects malformed and incorrectly sized uploads', () => {
    for (const value of ['<svg/>', 'A'.repeat(87384), '!'.repeat(87384), Buffer.alloc(65535).toString('base64')]) {
      expect(() => encodeAvatarPng(value)).toThrow(BadRequestException);
    }
  });
});
