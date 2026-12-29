import type { MetadataKind, RemovedMetadata } from './types';

export const METADATA_LABELS: Readonly<Record<MetadataKind, string>> = {
  c2pa: 'C2PA Content Credentials',
  xmp: 'XMP metadata',
  exif: 'EXIF metadata',
  iptc: 'IPTC / Photoshop metadata',
  text: 'Embedded text',
  comment: 'Comment',
  other: 'Other metadata',
};

const KIND_ORDER: readonly MetadataKind[] = [
  'c2pa',
  'xmp',
  'exif',
  'iptc',
  'text',
  'comment',
  'other',
];

export function summarizeRemoved(kinds: readonly MetadataKind[]): RemovedMetadata[] {
  const counts = new Map<MetadataKind, number>();
  for (const kind of kinds) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }

  return KIND_ORDER.flatMap((kind) => {
    const count = counts.get(kind);
    return count
      ? [{ kind, label: METADATA_LABELS[kind], count }]
      : [];
  });
}
