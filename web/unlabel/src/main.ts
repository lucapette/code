/* ==========================================================================
   Unlabel — remove hidden metadata from images before posting.

   Everything runs in the browser: files are read locally, cleaned in memory
   by the byte-level strippers, and offered back as a download. No network.
   ========================================================================== */

import Alpine from 'alpinejs';
import type { AlpineComponent } from 'alpinejs';

import { FORMAT_LABELS, cleanImage } from './clean';
import type { ImageFormat, RemovedMetadata } from './types';
import { buildZip } from './zip';

type Theme = 'dark' | 'light';

const MIME_TYPES: Readonly<Record<ImageFormat, string>> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const ACCEPTED_EXTENSIONS: Readonly<Record<ImageFormat, string>> = {
  jpeg: '.jpg',
  png: '.png',
  webp: '.webp',
};

interface ImageItem {
  readonly id: number;
  readonly name: string;
  readonly formatLabel: string;
  readonly originalSizeLabel: string;
  readonly cleanSizeLabel: string;
  readonly sizeChanged: boolean;
  readonly previewUrl: string;
  readonly cleanUrl: string;
  readonly cleanBlob: Blob | null;
  readonly cleanName: string;
  readonly removed: readonly RemovedMetadata[];
  readonly removedHeadline: string;
  readonly keptColorProfile: boolean;
  readonly keptOrientation: boolean;
  readonly error: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
}

function cleanedName(name: string, format: ImageFormat): string {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name || 'image';
  const extension = dot > 0 ? name.slice(dot) : ACCEPTED_EXTENSIONS[format];
  return `${base}-clean${extension}`;
}

function errorMessage(error: unknown): string {
  if (
    error instanceof Error &&
    error.message.startsWith('Unsupported image format')
  ) {
    return 'This isn\u2019t a JPEG, PNG, or WebP image.';
  }
  return 'This file couldn\u2019t be read as an image.';
}

let itemSeq = 0;

function emptyItem(id: number, name: string, error: string): ImageItem {
  return {
    id,
    name: name || 'Untitled image',
    formatLabel: '',
    originalSizeLabel: '',
    cleanSizeLabel: '',
    sizeChanged: false,
    previewUrl: '',
    cleanUrl: '',
    cleanBlob: null,
    cleanName: '',
    removed: [],
    removedHeadline: '',
    keptColorProfile: false,
    keptOrientation: false,
    error,
  };
}

function unlabelApp(): UnlabelApp {
  return {
    images: [],
    dragging: false,
    busy: false,
    packing: false,
    theme: 'dark',

    get cleanCount() {
      return this.images.filter((image) => image.error === null).length;
    },

    get downloadAllLabel() {
      if (this.cleanCount === 0) return 'Download clean images';
      if (this.cleanCount === 1) return 'Download clean image';
      return `Download ${this.cleanCount} clean images (ZIP)`;
    },

    init() {
      const saved = localStorage.getItem('unlabel-theme');
      if (saved === 'light' || saved === 'dark') {
        this.theme = saved;
      } else {
        this.theme = window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark';
      }
      this.applyTheme();
      window.addEventListener('paste', (event) => this.handlePaste(event));
    },

    /* --- Files ---------------------------------------------------------- */

    handleFileInput(event: Event) {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.files) return;
      const files = Array.from(input.files);
      input.value = '';
      void this.addFiles(files);
    },

    handleDrop(event: DragEvent) {
      this.dragging = false;
      const files = event.dataTransfer?.files;
      if (files) void this.addFiles(Array.from(files));
    },

    handlePaste(event: Event) {
      if (!(event instanceof ClipboardEvent) || !event.clipboardData) return;
      const files = Array.from(event.clipboardData.files);
      if (files.length === 0) return;
      event.preventDefault();
      void this.addFiles(files);
    },

    async addFiles(files: readonly File[]) {
      if (files.length === 0 || this.busy) return;
      this.busy = true;
      try {
        for (const file of files) {
          await this.addFile(file);
        }
      } finally {
        this.busy = false;
      }
    },

    async addFile(file: File) {
      const id = ++itemSeq;
      const previewUrl = URL.createObjectURL(file);
      let cleanUrl = '';

      try {
        const buffer = await file.arrayBuffer();
        const result = cleanImage(new Uint8Array(buffer));
        const cleanBlob = new Blob([new Uint8Array(result.bytes)], {
          type: MIME_TYPES[result.format],
        });
        cleanUrl = URL.createObjectURL(cleanBlob);

        const totalRemoved = result.removed.reduce(
          (count, item) => count + item.count,
          0,
        );
        const item: ImageItem = {
          id,
          name: file.name || 'Untitled image',
          formatLabel: FORMAT_LABELS[result.format],
          originalSizeLabel: formatBytes(file.size),
          cleanSizeLabel: formatBytes(result.bytes.length),
          sizeChanged: result.bytes.length !== file.size,
          previewUrl,
          cleanUrl,
          cleanBlob,
          cleanName: cleanedName(file.name, result.format),
          removed: result.removed,
          removedHeadline:
            totalRemoved > 0
              ? `Removed ${totalRemoved} hidden metadata block${totalRemoved === 1 ? '' : 's'}`
              : '',
          keptColorProfile: result.keptColorProfile,
          keptOrientation: result.keptOrientation,
          error: null,
        };
        this.images = [...this.images, item];
      } catch (error) {
        URL.revokeObjectURL(previewUrl);
        if (cleanUrl) URL.revokeObjectURL(cleanUrl);
        this.images = [
          ...this.images,
          emptyItem(id, file.name, errorMessage(error)),
        ];
      }
    },

    /* --- Result actions -------------------------------------------------- */

    download(image: ImageItem) {
      if (!image.cleanUrl || !image.cleanName) return;
      const link = document.createElement('a');
      link.href = image.cleanUrl;
      link.download = image.cleanName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    },

    async downloadAll() {
      if (this.packing) return;
      const ready = this.images.filter(
        (image): image is ImageItem & { cleanBlob: Blob } =>
          image.error === null && image.cleanBlob !== null,
      );
      if (ready.length === 0) return;
      if (ready.length === 1) {
        this.download(ready[0]);
        return;
      }

      this.packing = true;
      try {
        const entries = [];
        for (const image of ready) {
          const buffer = await image.cleanBlob.arrayBuffer();
          entries.push({ name: image.cleanName, data: new Uint8Array(buffer) });
        }
        const zip = buildZip(entries);
        const url = URL.createObjectURL(
          new Blob([new Uint8Array(zip)], { type: 'application/zip' }),
        );
        const link = document.createElement('a');
        link.href = url;
        link.download = 'unlabel-clean.zip';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } finally {
        this.packing = false;
      }
    },

    removeImage(id: number) {
      const image = this.images.find((candidate) => candidate.id === id);
      if (image) {
        if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
        if (image.cleanUrl) URL.revokeObjectURL(image.cleanUrl);
      }
      this.images = this.images.filter((candidate) => candidate.id !== id);
    },

    clearAll() {
      for (const image of this.images) {
        if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
        if (image.cleanUrl) URL.revokeObjectURL(image.cleanUrl);
      }
      this.images = [];
    },

    /* --- Theme ----------------------------------------------------------- */

    toggleTheme() {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('unlabel-theme', this.theme);
      this.applyTheme();
    },

    applyTheme() {
      const root = document.documentElement;
      root.classList.toggle('dark', this.theme === 'dark');
      root.classList.toggle('light', this.theme === 'light');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', this.theme === 'dark' ? '#0B0C10' : '#F7F8FA');
      }
    },
  };
}

export type UnlabelApp = AlpineComponent<UnlabelState>;

type UnlabelState = {
  images: ImageItem[];
  dragging: boolean;
  busy: boolean;
  packing: boolean;
  theme: Theme;

  readonly cleanCount: number;
  readonly downloadAllLabel: string;

  init(): void;
  handleFileInput(event: Event): void;
  handleDrop(event: DragEvent): void;
  handlePaste(event: Event): void;
  addFiles(files: readonly File[]): Promise<void>;
  addFile(file: File): Promise<void>;
  download(image: ImageItem): void;
  downloadAll(): Promise<void>;
  removeImage(id: number): void;
  clearAll(): void;
  toggleTheme(): void;
  applyTheme(): void;
};

document.addEventListener('alpine:init', () => {
  Alpine.data('unlabelApp', unlabelApp);
});

Alpine.start();
