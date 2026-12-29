import { describe, expect, it } from 'vitest';
import { cleanImage, detectFormat } from '../src/clean';
import {
  JPEG_EOI,
  JPEG_SOI,
  ascii,
  concatBytes,
  pngChunk,
  PNG_IEND,
  PNG_IHDR,
  PNG_SIGNATURE,
  segment,
} from './helpers';

describe('detectFormat', () => {
  it('recognizes JPEG, PNG and WebP signatures', () => {
    expect(detectFormat(Uint8Array.of(0xff, 0xd8, 0xff))).toBe('jpeg');
    expect(detectFormat(PNG_SIGNATURE)).toBe('png');
    expect(detectFormat(ascii('RIFF\0\0\0\0WEBP'))).toBe('webp');
    expect(detectFormat(ascii('GIF89a'))).toBe(null);
    expect(detectFormat(new Uint8Array(0))).toBe(null);
  });
});

describe('cleanImage', () => {
  it('dispatches by format and aggregates duplicate findings', () => {
    const input = concatBytes([
      PNG_SIGNATURE,
      PNG_IHDR,
      pngChunk('tEXt', concatBytes([ascii('Software\0'), ascii('Canva')])),
      pngChunk(
        'iTXt',
        concatBytes([
          ascii('XML:com.adobe.xmp\0'),
          Uint8Array.of(0, 0, 0, 0),
          ascii('<x:xmpmeta/>'),
        ]),
      ),
      pngChunk('tEXt', concatBytes([ascii('Comment\0'), ascii('hello')])),
      pngChunk('IDAT', Uint8Array.of(0x78, 0x9c, 0x03, 0x00)),
      PNG_IEND,
    ]);

    const result = cleanImage(input);

    expect(result.format).toBe('png');
    expect(result.removed).toEqual([
      { kind: 'xmp', label: 'XMP metadata', count: 1 },
      { kind: 'text', label: 'Embedded text', count: 2 },
    ]);
  });

  it('cleans a JPEG through the dispatcher', () => {
    const input = concatBytes([
      JPEG_SOI,
      segment(0xe1, concatBytes([ascii('Exif\0\0'), ascii('x')])),
      segment(0xda, Uint8Array.of(1, 1, 0, 0, 63, 0)),
      Uint8Array.of(0x12),
      JPEG_EOI,
    ]);
    const result = cleanImage(input);

    expect(result.format).toBe('jpeg');
    expect(result.removed).toEqual([
      { kind: 'exif', label: 'EXIF metadata', count: 1 },
    ]);
  });

  it('refuses unsupported formats', () => {
    expect(() => cleanImage(ascii('GIF89a'))).toThrow(
      'Unsupported image format',
    );
  });
});
