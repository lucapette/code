import { concatBytes } from '../src/util';

export { concatBytes };

export function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    out[i] = text.charCodeAt(i);
  }
  return out;
}

export function segment(marker: number, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + data.length);
  out[0] = 0xff;
  out[1] = marker;
  out[2] = (data.length + 2) >> 8;
  out[3] = (data.length + 2) & 0xff;
  out.set(data, 4);
  return out;
}

export const JPEG_SOI = Uint8Array.of(0xff, 0xd8);
export const JPEG_EOI = Uint8Array.of(0xff, 0xd9);

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export const PNG_SIGNATURE = Uint8Array.of(
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
);

export function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(ascii(type), 4);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc);
  return out;
}

export const PNG_IHDR = pngChunk(
  'IHDR',
  Uint8Array.of(0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0),
);
export const PNG_IEND = pngChunk('IEND', new Uint8Array(0));

export function webpChunk(id: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + data.length + (data.length & 1));
  out.set(ascii(id), 0);
  new DataView(out.buffer).setUint32(4, data.length, true);
  out.set(data, 8);
  return out;
}

export function webpFile(chunks: readonly Uint8Array[]): Uint8Array {
  const body = concatBytes(chunks);
  const out = new Uint8Array(12 + body.length);
  out.set(ascii('RIFF'), 0);
  new DataView(out.buffer).setUint32(4, 4 + body.length, true);
  out.set(ascii('WEBP'), 8);
  out.set(body, 12);
  return out;
}

export function vp8x(flags: number): Uint8Array {
  return webpChunk(
    'VP8X',
    Uint8Array.of(flags, 0, 0, 0, 0, 0, 0, 0, 0, 0),
  );
}

export function exifTiff(orientation: number, extraEntries = 0): Uint8Array {
  const count = 1 + extraEntries;
  const size = 8 + 2 + count * 12 + 4;
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  out[0] = 0x49;
  out[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, count, true);

  let entry = 10;
  view.setUint16(entry, 0x0112, true);
  view.setUint16(entry + 2, 3, true);
  view.setUint32(entry + 4, 1, true);
  view.setUint16(entry + 8, orientation, true);
  entry += 12;

  for (let i = 0; i < extraEntries; i += 1) {
    view.setUint16(entry, 0x0100, true);
    view.setUint16(entry + 2, 3, true);
    view.setUint32(entry + 4, 1, true);
    view.setUint16(entry + 8, 320, true);
    entry += 12;
  }

  view.setUint32(size - 4, 0, true);
  return out;
}
