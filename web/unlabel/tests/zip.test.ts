import { describe, expect, it } from 'vitest';
import { buildZip } from '../src/zip';
import type { ZipEntry } from '../src/zip';
import { ascii } from './helpers';

function parseZip(bytes: Uint8Array): { name: string; data: Uint8Array }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('No end-of-central-directory record');

  const total = view.getUint16(eocd + 10, true);
  let central = view.getUint32(eocd + 16, true);
  const entries: { name: string; data: Uint8Array }[] = [];
  const decoder = new TextDecoder();

  for (let i = 0; i < total; i += 1) {
    if (view.getUint32(central, true) !== 0x02014b50) {
      throw new Error('Bad central directory header');
    }
    const nameLength = view.getUint16(central + 28, true);
    const extraLength = view.getUint16(central + 30, true);
    const commentLength = view.getUint16(central + 32, true);
    const localOffset = view.getUint32(central + 42, true);
    const name = decoder.decode(
      bytes.subarray(central + 46, central + 46 + nameLength),
    );
    const size = view.getUint32(central + 24, true);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    entries.push({ name, data: bytes.slice(dataStart, dataStart + size) });
    central += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

describe('buildZip', () => {
  it('stores entries in order with their names and bytes', () => {
    const entries: ZipEntry[] = [
      { name: 'first.jpg', data: ascii('first image bytes') },
      { name: 'second.png', data: Uint8Array.of(1, 2, 3, 4, 5) },
    ];
    const zip = buildZip(entries);

    expect(parseZip(zip)).toEqual(entries);
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
  });

  it('makes duplicate filenames unique', () => {
    const zip = buildZip([
      { name: 'photo.jpg', data: ascii('one') },
      { name: 'photo.jpg', data: ascii('two') },
      { name: 'photo.jpg', data: ascii('three') },
    ]);

    expect(parseZip(zip).map((entry) => entry.name)).toEqual([
      'photo.jpg',
      'photo (2).jpg',
      'photo (3).jpg',
    ]);
  });

  it('writes a valid empty archive', () => {
    const zip = buildZip([]);

    expect(zip.length).toBe(22);
    expect(parseZip(zip)).toEqual([]);
  });
});
