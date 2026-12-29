import { minimalTiff, readOrientation } from './exif';
import type { FormatCleanResult, MetadataKind } from './types';
import { asciiAt, asciiBytes, concatBytes, crc32, readU32BE } from './util';

const PNG_METADATA_CHUNKS = new Map<string, MetadataKind>([
  ['eXIf', 'exif'],
  ['tEXt', 'text'],
  ['zTXt', 'text'],
  ['iTXt', 'text'],
  ['tIME', 'other'],
  ['caBX', 'c2pa'],
  ['C2PA', 'c2pa'],
]);

const XMP_KEYWORD = 'XML:com.adobe.xmp';

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(asciiBytes(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function textChunkKeyword(bytes: Uint8Array, start: number, end: number): string {
  let i = start;
  const limit = Math.min(end, start + 80);
  while (i < limit && bytes[i] !== 0) i += 1;
  return asciiAt(bytes, start, i - start);
}

function hasPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return signature.every((value, index) => bytes[index] === value);
}

export function cleanPng(bytes: Uint8Array): FormatCleanResult {
  if (!hasPngSignature(bytes)) {
    throw new Error('Invalid PNG file.');
  }

  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  const removedKinds: MetadataKind[] = [];
  let changed = false;
  let keptColorProfile = false;
  let keptOrientation = false;
  let pos = 8;
  let sawIend = false;

  while (pos < bytes.length) {
    if (pos + 12 > bytes.length) {
      throw new Error('Invalid PNG file.');
    }

    const length = readU32BE(bytes, pos);
    const type = asciiAt(bytes, pos + 4, 4);
    const dataStart = pos + 8;
    const chunkEnd = pos + 12 + length;
    if (chunkEnd > bytes.length) {
      throw new Error('Invalid PNG file.');
    }

    if (type === 'IEND') {
      parts.push(bytes.subarray(pos, chunkEnd));
      pos = chunkEnd;
      sawIend = true;
      break;
    }

    const metadataKind = PNG_METADATA_CHUNKS.get(type);
    if (metadataKind !== undefined) {
      let kind = metadataKind;
      const dataEnd = dataStart + length;
      if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt') {
        const keyword = textChunkKeyword(bytes, dataStart, dataEnd);
        if (keyword === XMP_KEYWORD) kind = 'xmp';
      }
      if (type === 'eXIf') {
        const orientation = readOrientation(bytes.subarray(dataStart, dataEnd));
        if (orientation && orientation.value !== 1) {
          parts.push(
            makePngChunk(
              'eXIf',
              minimalTiff(orientation.value, orientation.littleEndian),
            ),
          );
          keptOrientation = true;
        }
      }
      removedKinds.push(kind);
      changed = true;
    } else {
      parts.push(bytes.subarray(pos, chunkEnd));
      if (type === 'iCCP') keptColorProfile = true;
    }

    pos = chunkEnd;
  }

  if (!sawIend) {
    throw new Error('Invalid PNG file: missing IEND chunk.');
  }
  if (pos < bytes.length) {
    changed = true;
    removedKinds.push('other');
  }

  return {
    bytes: changed ? concatBytes(parts) : bytes.slice(),
    removedKinds,
    changed,
    keptColorProfile,
    keptOrientation,
  };
}
