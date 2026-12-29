import { describe, expect, it } from 'vitest';
import { minimalTiff, readOrientation } from '../src/exif';
import { exifTiff } from './helpers';

describe('readOrientation', () => {
  it('reads little- and big-endian TIFF blocks', () => {
    expect(readOrientation(exifTiff(6))).toEqual({
      value: 6,
      littleEndian: true,
    });
    expect(readOrientation(minimalTiff(3, false))).toEqual({
      value: 3,
      littleEndian: false,
    });
  });

  it('round-trips the minimal orientation block', () => {
    expect(readOrientation(minimalTiff(8, true))).toEqual({
      value: 8,
      littleEndian: true,
    });
    expect(readOrientation(minimalTiff(1, false))).toEqual({
      value: 1,
      littleEndian: false,
    });
  });

  it('returns null for malformed or absent blocks', () => {
    expect(readOrientation(new Uint8Array(0))).toBe(null);
    expect(readOrientation(new Uint8Array(32))).toBe(null);
    expect(readOrientation(minimalTiff(0, true))).toBe(null);
  });
});
