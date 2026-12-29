export type ImageFormat = 'jpeg' | 'png' | 'webp';

export type MetadataKind =
  | 'c2pa'
  | 'xmp'
  | 'exif'
  | 'iptc'
  | 'text'
  | 'comment'
  | 'other';

export interface RemovedMetadata {
  readonly kind: MetadataKind;
  readonly label: string;
  readonly count: number;
}

export interface FormatCleanResult {
  readonly bytes: Uint8Array;
  readonly removedKinds: readonly MetadataKind[];
  readonly changed: boolean;
  readonly keptColorProfile: boolean;
  readonly keptOrientation: boolean;
}

export interface CleanResult {
  readonly format: ImageFormat;
  readonly bytes: Uint8Array;
  readonly removed: readonly RemovedMetadata[];
  readonly changed: boolean;
  readonly keptColorProfile: boolean;
  readonly keptOrientation: boolean;
}
