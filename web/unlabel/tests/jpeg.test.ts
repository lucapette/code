import { describe, expect, it } from 'vitest';
import { minimalTiff } from '../src/exif';
import { cleanJpeg } from '../src/jpeg';
import {
  JPEG_EOI,
  JPEG_SOI,
  ascii,
  concatBytes,
  exifTiff,
  segment,
} from './helpers';

const JFIF = segment(
  0xe0,
  concatBytes([ascii('JFIF\0'), Uint8Array.of(1, 1, 0, 0, 1, 0, 1, 0, 0)]),
);
const ICC = segment(
  0xe2,
  concatBytes([ascii('ICC_PROFILE\0'), ascii('color profile')]),
);
const ADOBE = segment(0xee, ascii('Adobe'));
const DQT = segment(0xdb, Uint8Array.of(0, 1, 2, 3, 4));
const SOF0 = segment(0xc0, Uint8Array.of(8, 0, 1, 0, 1, 1, 1, 0x11, 0));
const SOS_HEADER = segment(0xda, Uint8Array.of(1, 1, 0, 0, 63, 0));

function imageWith(extras: readonly Uint8Array[]): Uint8Array {
  return concatBytes([
    JPEG_SOI,
    ...extras,
    DQT,
    SOF0,
    SOS_HEADER,
    Uint8Array.of(0x12, 0x34, 0xff, 0x00, 0x56),
    JPEG_EOI,
  ]);
}

describe('cleanJpeg', () => {
  it('drops EXIF, XMP, C2PA, IPTC and comments, keeping the image data', () => {
    const exif = segment(
      0xe1,
      concatBytes([ascii('Exif\0\0'), ascii('exif payload')]),
    );
    const xmp = segment(
      0xe1,
      concatBytes([
        ascii('http://ns.adobe.com/xap/1.0/\0'),
        ascii('<x:xmpmeta/>'),
      ]),
    );
    const c2pa = segment(
      0xeb,
      concatBytes([ascii('JP'), ascii('manifest store')]),
    );
    const iptc = segment(
      0xed,
      concatBytes([ascii('Photoshop 3.0\0'), ascii('iptc')]),
    );
    const comment = segment(0xfe, ascii('generated with AI'));

    const input = imageWith([exif, xmp, c2pa, iptc, comment, JFIF, ICC, ADOBE]);
    const result = cleanJpeg(input);

    expect(result.changed).toBe(true);
    expect(result.keptColorProfile).toBe(true);
    expect(result.removedKinds).toEqual(['exif', 'xmp', 'c2pa', 'iptc', 'comment']);
    expect(result.bytes).toEqual(imageWith([JFIF, ICC, ADOBE]));
  });

  it('keeps the JFIF header but drops an APP0 thumbnail block', () => {
    const jfxx = segment(
      0xe0,
      concatBytes([ascii('JFXX\0'), Uint8Array.of(0x10, 0x00, 0x00)]),
    );
    const result = cleanJpeg(imageWith([jfxx]));

    expect(result.removedKinds).toEqual(['other']);
    expect(result.bytes).toEqual(imageWith([]));
  });

  it('preserves progressive scans, stuffed bytes and restart markers', () => {
    const dht = segment(0xc4, Uint8Array.of(1, 2, 3, 4));
    const scan1 = concatBytes([
      segment(0xda, Uint8Array.of(1, 1, 0, 0, 63, 0)),
      Uint8Array.of(0x11, 0xff, 0x00, 0x22, 0xff, 0xd0, 0x33),
    ]);
    const scan2 = concatBytes([
      segment(0xda, Uint8Array.of(1, 1, 0, 0, 63, 0)),
      Uint8Array.of(0x44, 0xff, 0x00, 0x55),
    ]);
    const input = concatBytes([
      JPEG_SOI,
      dht,
      SOF0,
      scan1,
      dht,
      scan2,
      JPEG_EOI,
    ]);

    const result = cleanJpeg(input);

    expect(result.changed).toBe(false);
    expect(result.bytes).toEqual(input);
  });

  it('drops data after the end-of-image marker', () => {
    const input = concatBytes([
      imageWith([]),
      ascii('trailing metadata'),
    ]);
    const result = cleanJpeg(input);

    expect(result.changed).toBe(true);
    expect(result.removedKinds).toEqual(['other']);
    expect(result.bytes).toEqual(imageWith([]));
  });

  it('keeps only the EXIF orientation tag when it is not upright', () => {
    const input = imageWith([
      segment(
        0xe1,
        concatBytes([ascii('Exif\0\0'), exifTiff(6, 1)]),
      ),
    ]);
    const expected = imageWith([
      segment(
        0xe1,
        concatBytes([ascii('Exif\0\0'), minimalTiff(6, true)]),
      ),
    ]);

    const result = cleanJpeg(input);

    expect(result.keptOrientation).toBe(true);
    expect(result.removedKinds).toEqual(['exif']);
    expect(result.bytes).toEqual(expected);
  });

  it('drops EXIF entirely when orientation is upright', () => {
    const input = imageWith([
      segment(
        0xe1,
        concatBytes([ascii('Exif\0\0'), exifTiff(1, 1)]),
      ),
    ]);

    const result = cleanJpeg(input);

    expect(result.keptOrientation).toBe(false);
    expect(result.bytes).toEqual(imageWith([]));
  });

  it('rejects truncated and marker-less data', () => {
    expect(() => cleanJpeg(Uint8Array.of(0xff, 0xd8))).toThrow();
    expect(() =>
      cleanJpeg(Uint8Array.of(0xff, 0xd8, 0xff, 0xe1, 0x00)),
    ).toThrow();
    expect(() => cleanJpeg(Uint8Array.of(0x00, 0x01, 0x02))).toThrow();
  });
});
