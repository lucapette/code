# Unlabel

A tiny browser-only tool that removes hidden metadata from images before you
post them — built for the "Instagram labelled my Canva image as AI" case.

Part of the [monorepo](../../README.md). Same Vite + TypeScript + Alpine.js
setup as [timer](../timer): no server, no build-time services, and the whole
app is a static `dist/` folder.

## Features

- Drop, choose, or paste **JPEG, PNG and WebP** images; several at once
- Lossless, byte-level cleanup — the compressed pixel data is copied through
  untouched:
  - JPEG: strips EXIF, XMP, IPTC/Photoshop, C2PA/JUMBF (APP11), comments and
    other APP metadata, while keeping JFIF, the ICC color profile and Adobe
    color-transform metadata
  - PNG: strips `eXIf`, `tEXt`, `zTXt`, `iTXt`, `tIME` and C2PA (`caBX`),
    while keeping `iCCP` and the image chunks
  - WebP: strips `EXIF`, `XMP `, `C2PA` and unknown metadata chunks, clears
    the matching flags in `VP8X`, and rebuilds the RIFF header
- Preserves the **rotation tag** (when the image needs one) and the **color
  profile**, so phone photos stay upright and colors don't shift
- Shows a preview tile for every dropped image, with exactly what was found,
  its size before/after, and a small remove control
- One download action for the whole batch: a single file for one image, or a
  ZIP (`name-clean.ext` entries) when several are ready
- Everything stays on the device: files are read with `File.arrayBuffer()`
  and cleaned in memory, with no network requests
- Small, responsive UI with light/dark themes

## Limits

- Only JPEG, PNG and WebP are handled; HEIC, AVIF and GIF are rejected with a
  clear message.
- It can't remove a watermark baked into the pixels (e.g. SynthID), and
  Instagram can still apply its own AI label from its own detection.
- Metadata in video files is out of scope.

## Run it

```sh
npm install
npm run dev        # dev server
npm run build      # production build → dist/ (self-contained, offline)
npm run preview    # serve the build
```

## Test it

```sh
npm test            # run once (Vitest)
npm run test:watch  # watch mode
npm run type-check  # strict TypeScript check (tsc --noEmit)
```

The format handlers are pure functions over `Uint8Array`, so the tests build
synthetic files segment by segment and assert both the removed metadata and
that the remaining bytes (including compressed scan data) are preserved.

## Deploy it

It is a static-site build, designed for **Cloudflare Pages via GitHub
integration**. Once the repository is connected, use:

| Setting | Value |
|---------|-------|
| Root directory | `web/unlabel` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | from `.nvmrc` (22) |

No Functions, Workers, bindings or environment variables are needed.

## How it works

`src/clean.ts` detects the format from the file signature and dispatches to
`src/jpeg.ts`, `src/png.ts` or `src/webp.ts`. Each handler walks the
container's structural units, drops metadata units (and only those), and
reassembles the file. When an image has a non-identity EXIF orientation,
`src/exif.ts` builds a minimal TIFF block containing just the Orientation
tag so the photo still displays upright. `src/findings.ts` groups the
removed items for display.

`src/main.ts` is a single Alpine.js component; `index.html` binds to it and
`src/style.css` implements the flat, minimal theme (dark/light via CSS
classes, default `prefers-color-scheme`). `localStorage` stores only the
chosen theme (`unlabel-theme`). `src/zip.ts` is a tiny dependency-free ZIP
writer (stored entries) used by the single batch download action.

## Project layout

| File | Purpose |
|------|---------|
| `index.html` | Markup + Alpine bindings |
| `src/main.ts` | Alpine component: file intake, previews, downloads, theme |
| `src/clean.ts` | Format detection + cleaning dispatch |
| `src/jpeg.ts` | JPEG segment cleaner |
| `src/png.ts` | PNG chunk cleaner |
| `src/webp.ts` | WebP RIFF chunk cleaner |
| `src/exif.ts` | EXIF orientation reader and minimal TIFF writer |
| `src/findings.ts` | Metadata labels + aggregation |
| `src/types.ts` | Shared types |
| `src/util.ts` | Byte helpers |
| `src/zip.ts` | Minimal ZIP writer for multi-image downloads |
| `src/style.css` | Theme and layout |
| `tests/*.test.ts` | Vitest coverage for the strippers and EXIF helper |
| `package.json` | Vite/Vitest tooling, Alpine.js dependency |
