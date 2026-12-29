import { cleanJpeg } from './jpeg';
import { cleanPng } from './png';
import { cleanWebp } from './webp';
import { summarizeRemoved } from './findings';
import type { CleanResult, ImageFormat } from './types';

export const FORMAT_LABELS: Readonly<Record<ImageFormat, string>> = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
};

export function detectFormat(bytes: Uint8Array): ImageFormat | null {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function cleanImage(bytes: Uint8Array): CleanResult {
  const format = detectFormat(bytes);
  if (format === null) {
    throw new Error('Unsupported image format. Use JPEG, PNG or WebP.');
  }

  const result =
    format === 'jpeg'
      ? cleanJpeg(bytes)
      : format === 'png'
        ? cleanPng(bytes)
        : cleanWebp(bytes);

  return {
    format,
    bytes: result.bytes,
    removed: summarizeRemoved(result.removedKinds),
    changed: result.changed,
    keptColorProfile: result.keptColorProfile,
    keptOrientation: result.keptOrientation,
  };
}
