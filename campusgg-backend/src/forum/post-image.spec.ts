import { encodePostImage, MAX_IMAGE_SIDE } from './post-image';
import { inflateSync } from 'node:zlib';

describe('forum post image encoding', () => {
  it('encodes bounded raw pixels as a real PNG', () => {
    const pixels = Buffer.alloc(12);
    pixels.writeUInt32BE(1, 0);
    pixels.writeUInt32BE(1, 4);
    pixels.set([255, 0, 0, 255], 8);
    const png = encodePostImage(pixels);
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(png.readUInt32BE(16)).toBe(1);
    expect(png.readUInt32BE(20)).toBe(1);
    const idat = png.indexOf('IDAT');
    const length = png.readUInt32BE(idat - 4);
    expect([...inflateSync(png.subarray(idat + 4, idat + 4 + length))]).toEqual(
      [0, 255, 0, 0, 255],
    );
  });
  it('rejects oversized dimensions, truncated data and arbitrary markup', () => {
    const bad = Buffer.alloc(12);
    bad.writeUInt32BE(MAX_IMAGE_SIDE + 1, 0);
    bad.writeUInt32BE(1, 4);
    expect(() => encodePostImage(bad)).toThrow();
    bad.writeUInt32BE(2, 0);
    expect(() => encodePostImage(bad)).toThrow();
    expect(() =>
      encodePostImage(Buffer.from('<svg onload=alert(1)>')),
    ).toThrow();
  });
});
