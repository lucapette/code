import { describe, expect, it } from 'vitest';
import { minimalTiff } from '../src/exif';
import { cleanPng } from '../src/png';
import {
  PNG_IEND,
  PNG_IHDR,
  PNG_SIGNATURE,
  ascii,
  concatBytes,
  exifTiff,
  pngChunk,
} from './helpers';

const IDAT = pngChunk('IDAT', Uint8Array.of(0x78, 0x9c, 0x03, 0x00));
const ICC = pngChunk(
  'iCCP',
  concatBytes([ascii('ICC Profile\0'), Uint8Array.of(0), ascii('profile')]),
);
const PHYS = pngChunk('pHYs', Uint8Array.of(0, 0, 0x0b, 0x13, 0, 0, 0x0b, 0x13, 1));

function png(parts: readonly Uint8Array[]): Uint8Array {
  return concatBytes([PNG_SIGNATURE, ...parts]);
}

describe('cleanPng', () => {
  it('drops EXIF, XMP, text, time and C2PA chunks while keeping the color profile', () => {
    const exif = pngChunk('eXIf', ascii('exif payload'));
    const xmp = pngChunk(
      'iTXt',
      concatBytes([
        ascii('XML:com.adobe.xmp\0'),
        Uint8Array.of(0, 0, 0, 0),
        ascii('<x:xmpmeta/>'),
      ]),
    );
    const text = pngChunk('tEXt', concatBytes([ascii('Software\0'), ascii('Canva')]));
    const compressedText = pngChunk(
      'zTXt',
      concatBytes([ascii('Comment\0'), Uint8Array.of(0), ascii('data')]),
    );
    const time = pngChunk('tIME', Uint8Array.of(0x07, 0xea, 12, 29, 12, 0, 0));
    const c2pa = pngChunk('caBX', ascii('manifest store'));

    const input = png([
      PNG_IHDR,
      ICC,
      PHYS,
      exif,
      xmp,
      text,
      compressedText,
      time,
      c2pa,
      IDAT,
      PNG_IEND,
    ]);
    const result = cleanPng(input);

    expect(result.changed).toBe(true);
    expect(result.keptColorProfile).toBe(true);
    expect(result.removedKinds).toEqual([
      'exif',
      'xmp',
      'text',
      'text',
      'other',
      'c2pa',
    ]);
    expect(result.bytes).toEqual(
      png([PNG_IHDR, ICC, PHYS, IDAT, PNG_IEND]),
    );
  });

  it('returns an untouched copy when there is nothing to remove', () => {
    const input = png([PNG_IHDR, PHYS, IDAT, PNG_IEND]);
    const result = cleanPng(input);

    expect(result.changed).toBe(false);
    expect(result.removedKinds).toEqual([]);
    expect(result.keptColorProfile).toBe(false);
    expect(result.bytes).toEqual(input);
  });

  it('drops trailing data after IEND', () => {
    const base = png([PNG_IHDR, IDAT, PNG_IEND]);
    const result = cleanPng(concatBytes([base, ascii('junk')]));

    expect(result.changed).toBe(true);
    expect(result.removedKinds).toEqual(['other']);
    expect(result.bytes).toEqual(base);
  });

  it('keeps only the orientation tag inside eXIf', () => {
    const input = png([
      PNG_IHDR,
      pngChunk('eXIf', exifTiff(3, 1)),
      IDAT,
      PNG_IEND,
    ]);
    const expected = png([
      PNG_IHDR,
      pngChunk('eXIf', minimalTiff(3, true)),
      IDAT,
      PNG_IEND,
    ]);

    const result = cleanPng(input);

    expect(result.keptOrientation).toBe(true);
    expect(result.removedKinds).toEqual(['exif']);
    expect(result.bytes).toEqual(expected);
  });

  it('rejects missing IEND and truncated chunks', () => {
    expect(() => cleanPng(png([PNG_IHDR, IDAT]))).toThrow();
    expect(() =>
      cleanPng(png([PNG_IHDR, Uint8Array.of(0, 0, 0, 4, 0x49, 0x44, 0x41, 0x54)])),
    ).toThrow();
    expect(() => cleanPng(ascii('not a png'))).toThrow();
  });
});
