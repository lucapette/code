# Leading developers — web edition

The free web edition of _Leading developers_, built with Eleventy from the book
sources in the parent directory (`0-introduction.md` … `7-appendix.md`).

Deployed to <https://leading-developers.lucapette.me>.

## How it works

- [`eleventy.config.ts`](eleventy.config.ts) reads the chapter files, splits
  each chapter at `##` into one page per section, and renders the Markdown with
  `markdown-it`.
- Page paths mirror the old mdBook output (`/people.html`,
  `/people/hiring.html`, …) so links printed in the PDF/EPUB editions keep
  working.
- Templates live in `src`: [`book-page.liquid`](src/book-page.liquid) paginates
  over every page of the book, [`index.liquid`](src/index.liquid) serves the
  introduction at `/`, and [`_layouts/book.liquid`](src/_layouts/book.liquid) is
  the chrome (top bar, sidebar, footer).
- Styling is a single stylesheet, [`src/assets/book.css`](src/assets/book.css).

Chapter sources stay in the parent directory — do not edit Markdown here.

## Commands

```bash
npm ci              # install exactly what package-lock.json pins
npm run build       # -> _site
npm run dev         # local server on :8080
npm run typecheck
npm run lint
```

`npm` is the only package manager here; `package-lock.json` is committed.

Two details worth knowing before touching [`package.json`](package.json):

- Every dependency is a devDependency, because Eleventy and friends are build
  tools, not runtime code. Cloudflare builds with `NODE_ENV=production`, and npm
  reads that as "omit devDependencies", which leaves the build with no `eleventy`
  binary. [`.npmrc`](.npmrc) pins `include=dev` so a plain `npm ci` is enough.
- Node's own TypeScript support only strips types from 22.18 on, so the scripts
  register `tsx` explicitly (`NODE_OPTIONS=--import=tsx`) instead of depending on
  the installed Node version.

## Deploy (Cloudflare Pages)

Create a Pages project from the `lucapette/code` repository:

- Root directory: `web/leading-developers/site`
- Build command: `npm ci && npm run build`
- Build output directory: `_site`
- Custom domain: `leading-developers.lucapette.me`

Leave the build command as `npm ci && npm run build`: no `yarn`, no extra flags.
[`.nvmrc`](.nvmrc) asks for Node 22.

The build reads the chapter Markdown from the parent directory, so the project
root must be this directory while the repository is still checked out in full.

Pushes to `main` rebuild it, same as the main site.

## Notes

- PDF/EPUB generation is parked. The old `bin/` + Pandoc pipeline still exists in
  the parent directory but is not used here.
- Of that pipeline, only `make epub` has been seen working end to end: 82 KB,
  stylesheet embedded, but with the Mermaid filter removed, because
  `mermaid-filter` needs a Chromium this environment cannot run. `make pdf` has
  never been run — `weasyprint` is not installed.
- The one Mermaid diagram loads Mermaid from jsDelivr on the pages that need it.
