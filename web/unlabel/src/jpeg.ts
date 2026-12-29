import { minimalTiff, readOrientation } from './exif';
import type { FormatCleanResult, MetadataKind } from './types';
import { asciiBytes, concatBytes, startsWithAscii } from './util';

const EXIF_PREFIX = 'Exif\0\0';
const XMP_PREFIX = 'http://ns.adobe.com/xap/1.0/\0';
const EXTENDED_XMP_PREFIX = 'http://ns.adobe.com/xmp/extension/\0';
const ICC_PREFIX = 'ICC_PROFILE\0';
const JFIF_PREFIX = 'JFIF\0';
const EXIF_PREFIX_BYTES = asciiBytes(EXIF_PREFIX);

function classifyApp1(bytes: Uint8Array, dataStart: number): MetadataKind {
  if (startsWithAscii(bytes, dataStart, EXIF_PREFIX)) return 'exif';
  if (
    startsWithAscii(bytes, dataStart, XMP_PREFIX) ||
    startsWithAscii(bytes, dataStart, EXTENDED_XMP_PREFIX)
  ) {
    return 'xmp';
  }
  return 'other';
}

function exifSegment(tiff: Uint8Array): Uint8Array {
  const payload = concatBytes([EXIF_PREFIX_BYTES, tiff]);
  const out = new Uint8Array(4 + payload.length);
  out[0] = 0xff;
  out[1] = 0xe1;
  out[2] = ((payload.length + 2) >> 8) & 0xff;
  out[3] = (payload.length + 2) & 0xff;
  out.set(payload, 4);
  return out;
}

export function cleanJpeg(bytes: Uint8Array): FormatCleanResult {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error('Invalid JPEG file.');
  }

  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  const removedKinds: MetadataKind[] = [];
  let changed = false;
  let keptColorProfile = false;
  let keptOrientation = false;
  let pos = 2;
  let finished = false;

  while (pos < bytes.length) {
    if (bytes[pos] !== 0xff) {
      throw new Error('Invalid JPEG file.');
    }

    let markerIndex = pos + 1;
    while (markerIndex < bytes.length && bytes[markerIndex] === 0xff) {
      markerIndex += 1;
    }
    if (markerIndex >= bytes.length) {
      throw new Error('Invalid JPEG file.');
    }

    const marker = bytes[markerIndex];
    const standaloneEnd = markerIndex + 1;

    if (marker === 0xd9) {
      parts.push(bytes.subarray(pos, standaloneEnd));
      pos = standaloneEnd;
      finished = true;
      break;
    }

    if (
      marker === 0xd8 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      parts.push(bytes.subarray(pos, standaloneEnd));
      pos = standaloneEnd;
      continue;
    }

    if (markerIndex + 2 >= bytes.length) {
      throw new Error('Invalid JPEG file.');
    }
    const segmentLength = (bytes[markerIndex + 1] << 8) | bytes[markerIndex + 2];
    if (segmentLength < 2) {
      throw new Error('Invalid JPEG file.');
    }
    const segmentEnd = markerIndex + 1 + segmentLength;
    if (segmentEnd > bytes.length) {
      throw new Error('Invalid JPEG file.');
    }
    const dataStart = markerIndex + 3;

    if (marker === 0xda) {
      /* Start of scan: copy the header, then the entropy-coded data up to
         the next real marker. Progressive JPEGs repeat this for each scan. */
      parts.push(bytes.subarray(pos, segmentEnd));
      let scan = segmentEnd;
      while (scan < bytes.length) {
        if (bytes[scan] !== 0xff) {
          scan += 1;
          continue;
        }
        if (scan + 1 >= bytes.length) {
          throw new Error('Invalid JPEG file.');
        }
        const next = bytes[scan + 1];
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
          scan += 2;
          continue;
        }
        if (next === 0xff) {
          scan += 1;
          continue;
        }
        break;
      }
      if (scan >= bytes.length) {
        throw new Error('Invalid JPEG file.');
      }
      parts.push(bytes.subarray(segmentEnd, scan));
      pos = scan;
      continue;
    }

    let keep = true;

    if (marker === 0xfe) {
      keep = false;
      removedKinds.push('comment');
    } else if (marker === 0xe0) {
      if (!startsWithAscii(bytes, dataStart, JFIF_PREFIX)) {
        keep = false;
        removedKinds.push('other');
      }
    } else if (marker === 0xe1) {
      if (classifyApp1(bytes, dataStart) === 'exif') {
        const tiff = bytes.subarray(
          dataStart + EXIF_PREFIX.length,
          segmentEnd,
        );
        const orientation = readOrientation(tiff);
        if (orientation && orientation.value !== 1) {
          parts.push(
            exifSegment(
              minimalTiff(orientation.value, orientation.littleEndian),
            ),
          );
          keptOrientation = true;
        }
      }
      keep = false;
      removedKinds.push(classifyApp1(bytes, dataStart));
    } else if (marker === 0xe2) {
      if (!startsWithAscii(bytes, dataStart, ICC_PREFIX)) {
        keep = false;
        removedKinds.push('other');
      } else {
        keptColorProfile = true;
      }
    } else if (marker === 0xeb) {
      keep = false;
      removedKinds.push(startsWithAscii(bytes, dataStart, 'JP') ? 'c2pa' : 'other');
    } else if (marker === 0xed) {
      keep = false;
      removedKinds.push('iptc');
    } else if (marker === 0xee) {
      /* Adobe APP14 carries the color transform; keep it. */
    } else if (marker >= 0xe0 && marker <= 0xef) {
      keep = false;
      removedKinds.push('other');
    }

    if (keep) {
      parts.push(bytes.subarray(pos, segmentEnd));
    } else {
      changed = true;
    }
    pos = segmentEnd;
  }

  if (!finished) {
    throw new Error('Invalid JPEG file: missing end-of-image marker.');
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
