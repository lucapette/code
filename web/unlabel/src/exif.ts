export interface Orientation {
  readonly value: number;
  readonly littleEndian: boolean;
}

/* Read the Orientation tag (0x0112) from a TIFF/EXIF block. Both PNG's eXIf
   chunk and WebP's EXIF chunk store the TIFF block directly; JPEG stores it
   after the "Exif\0\0" prefix. Malformed blocks simply yield null. */
export function readOrientation(tiff: Uint8Array): Orientation | null {
  if (tiff.length < 8) return null;

  let littleEndian: boolean;
  if (tiff[0] === 0x49 && tiff[1] === 0x49) {
    littleEndian = true;
  } else if (tiff[0] === 0x4d && tiff[1] === 0x4d) {
    littleEndian = false;
  } else {
    return null;
  }

  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  if (view.getUint16(2, littleEndian) !== 42) return null;

  const ifdOffset = view.getUint32(4, littleEndian);
  if (ifdOffset + 2 > tiff.length) return null;
  const count = view.getUint16(ifdOffset, littleEndian);

  for (let i = 0; i < count; i += 1) {
    const entry = ifdOffset + 2 + i * 12;
    if (entry + 12 > tiff.length) return null;
    if (view.getUint16(entry, littleEndian) !== 0x0112) continue;

    const type = view.getUint16(entry + 2, littleEndian);
    const valueCount = view.getUint32(entry + 4, littleEndian);
    if (type !== 3 || valueCount !== 1) return null;

    const value = view.getUint16(entry + 8, littleEndian);
    if (value < 1 || value > 8) return null;
    return { value, littleEndian };
  }

  return null;
}

/* A small EXIF block containing only the Orientation tag. Keeping this tag
   stops phone photos from displaying sideways once the rest of EXIF goes. */
export function minimalTiff(orientation: number, littleEndian: boolean): Uint8Array {
  const out = new Uint8Array(26);
  const view = new DataView(out.buffer);
  out[0] = littleEndian ? 0x49 : 0x4d;
  out[1] = out[0];
  view.setUint16(2, 42, littleEndian);
  view.setUint32(4, 8, littleEndian);
  view.setUint16(8, 1, littleEndian);
  view.setUint16(10, 0x0112, littleEndian);
  view.setUint16(12, 3, littleEndian);
  view.setUint32(14, 1, littleEndian);
  view.setUint16(18, orientation, littleEndian);
  view.setUint32(22, 0, littleEndian);
  return out;
}
