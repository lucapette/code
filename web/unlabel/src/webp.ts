import { minimalTiff, readOrientation } from './exif';
import type { FormatCleanResult, MetadataKind } from './types';
import {
  asciiAt,
  asciiBytes,
  concatBytes,
  readU32LE,
  startsWithAscii,
  writeU32LE,
} from './util';

const WEBP_KEEP_CHUNKS = new Set([
  'VP8 ',
  'VP8L',
  'VP8X',
  'ALPH',
  'ANIM',
  'ANMF',
  'ICCP',
]);

const WEBP_METADATA_CHUNKS = new Map<string, MetadataKind>([
  ['EXIF', 'exif'],
  ['XMP ', 'xmp'],
  ['C2PA', 'c2pa'],
]);

/* VP8X flags byte: ICC (0x20), alpha (0x10), EXIF (0x08), XMP (0x04),
   animation (0x02). XMP is always removed; EXIF survives only as the
   orientation tag needed to keep phone photos upright. */
const WEBP_EXIF_FLAG = 0x08;
const WEBP_XMP_FLAG = 0x04;

function makeWebpChunk(id: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + data.length + (data.length & 1));
  out.set(asciiBytes(id), 0);
  new DataView(out.buffer).setUint32(4, data.length, true);
  out.set(data, 8);
  return out;
}

export function cleanWebp(bytes: Uint8Array): FormatCleanResult {
  if (
    bytes.length < 12 ||
    !startsWithAscii(bytes, 0, 'RIFF') ||
    !startsWithAscii(bytes, 8, 'WEBP')
  ) {
    throw new Error('Invalid WebP file.');
  }

  const riffEnd = 8 + readU32LE(bytes, 4);
  if (riffEnd < 12 || riffEnd > bytes.length) {
    throw new Error('Invalid WebP file.');
  }

  const chunks: Uint8Array[] = [];
  const removedKinds: MetadataKind[] = [];
  let changed = false;
  let keptColorProfile = false;
  let keptOrientation = false;
  let vp8x: Uint8Array | null = null;
  let pos = 12;

  while (pos < riffEnd) {
    if (pos + 8 > riffEnd) {
      throw new Error('Invalid WebP file.');
    }

    const id = asciiAt(bytes, pos, 4);
    const size = readU32LE(bytes, pos + 4);
    const dataEnd = pos + 8 + size;
    const chunkEnd = dataEnd + (size & 1);
    if (chunkEnd > riffEnd) {
      throw new Error('Invalid WebP file.');
    }

    if (id === 'VP8X') {
      if (size < 1) {
        throw new Error('Invalid WebP file.');
      }
      const raw = bytes.slice(pos, chunkEnd);
      vp8x = raw;
      chunks.push(raw);
    } else if (id === 'EXIF') {
      const orientation = readOrientation(bytes.subarray(pos + 8, dataEnd));
      if (orientation && orientation.value !== 1) {
        chunks.push(
          makeWebpChunk(
            'EXIF',
            minimalTiff(orientation.value, orientation.littleEndian),
          ),
        );
        keptOrientation = true;
      }
      removedKinds.push('exif');
      changed = true;
    } else if (WEBP_KEEP_CHUNKS.has(id)) {
      chunks.push(bytes.subarray(pos, chunkEnd));
      if (id === 'ICCP') keptColorProfile = true;
    } else {
      removedKinds.push(WEBP_METADATA_CHUNKS.get(id) ?? 'other');
      changed = true;
    }

    pos = chunkEnd;
  }

  if (vp8x) {
    const flags = vp8x[8];
    let nextFlags = flags & ~WEBP_XMP_FLAG;
    if (keptOrientation) {
      nextFlags |= WEBP_EXIF_FLAG;
    } else {
      nextFlags &= ~WEBP_EXIF_FLAG;
    }
    if (nextFlags !== flags) {
      vp8x[8] = nextFlags;
      changed = true;
    }
  }
  if (riffEnd < bytes.length) {
    changed = true;
    removedKinds.push('other');
  }

  if (!changed) {
    return {
      bytes: bytes.slice(),
      removedKinds,
      changed,
      keptColorProfile,
      keptOrientation,
    };
  }

  let chunkBytes = 0;
  for (const chunk of chunks) chunkBytes += chunk.length;

  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 4), 0);
  writeU32LE(header, 4, 4 + chunkBytes);
  header.set(bytes.subarray(8, 12), 8);

  return {
    bytes: concatBytes([header, ...chunks]),
    removedKinds,
    changed,
    keptColorProfile,
    keptOrientation,
  };
}
