import { describe, expect, it } from 'vitest';
import { minimalTiff } from '../src/exif';
import { cleanWebp } from '../src/webp';
import {
  ascii,
  concatBytes,
  exifTiff,
  vp8x,
  webpChunk,
  webpFile,
} from './helpers';

const ICC = webpChunk('ICCP', ascii('color profile'));
const VP8 = webpChunk('VP8 ', ascii('image'));

describe('cleanWebp', () => {
  it('drops EXIF, XMP, C2PA and unknown chunks, clears VP8X flags, and fixes the RIFF size', () => {
    const input = webpFile([
      vp8x(0x20 | 0x08 | 0x04),
      ICC,
      VP8,
      webpChunk('EXIF', ascii('exif payload')),
      webpChunk('XMP ', ascii('<x:xmpmeta/>')),
      webpChunk('C2PA', ascii('manifest store')),
      webpChunk('JUNK', ascii('other metadata')),
    ]);

    const result = cleanWebp(input);
    const expected = webpFile([vp8x(0x20), ICC, VP8]);

    expect(result.changed).toBe(true);
    expect(result.keptColorProfile).toBe(true);
    expect(result.removedKinds).toEqual(['exif', 'xmp', 'c2pa', 'other']);
    expect(result.bytes).toEqual(expected);
    expect(new DataView(result.bytes.buffer).getUint32(4, true)).toBe(
      result.bytes.length - 8,
    );
  });

  it('returns an untouched copy when there is nothing to remove', () => {
    const input = webpFile([vp8x(0x00), VP8]);
    const result = cleanWebp(input);

    expect(result.changed).toBe(false);
    expect(result.removedKinds).toEqual([]);
    expect(result.bytes).toEqual(input);
  });

  it('preserves odd-sized chunk padding', () => {
    const odd = webpChunk('VP8L', Uint8Array.of(1, 2, 3));
    const input = webpFile([vp8x(0x00), odd]);
    const result = cleanWebp(input);

    expect(result.changed).toBe(false);
    expect(result.bytes).toEqual(input);
  });

  it('drops trailing bytes after the RIFF container', () => {
    const base = webpFile([vp8x(0x00), VP8]);
    const result = cleanWebp(concatBytes([base, ascii('junk')]));

    expect(result.changed).toBe(true);
    expect(result.removedKinds).toEqual(['other']);
    expect(result.bytes).toEqual(base);
  });

  it('keeps only orientation EXIF and its flag while dropping XMP', () => {
    const input = webpFile([
      vp8x(0x0c),
      VP8,
      webpChunk('EXIF', exifTiff(6, 1)),
      webpChunk('XMP ', ascii('<x:xmpmeta/>')),
    ]);
    const expected = webpFile([
      vp8x(0x08),
      VP8,
      webpChunk('EXIF', minimalTiff(6, true)),
    ]);

    const result = cleanWebp(input);

    expect(result.keptOrientation).toBe(true);
    expect(result.removedKinds).toEqual(['exif', 'xmp']);
    expect(result.bytes).toEqual(expected);
  });

  it('rejects invalid containers', () => {
    expect(() => cleanWebp(ascii('RIFF'))).toThrow();
    expect(() => cleanWebp(ascii('nope nope nope'))).toThrow();
    expect(() =>
      cleanWebp(concatBytes([webpFile([vp8x(0)]), ascii('x')]).subarray(0, 13)),
    ).toThrow();
  });
});
