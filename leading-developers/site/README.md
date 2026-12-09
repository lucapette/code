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
- Templates live in `src/`: [`book-page.liquid`](src/book-page.liquid) paginates
  over every page of the book, [`index.liquid`](src/index.liquid) serves the
  introduction at `/`, and [`_layouts/book.liquid`](src/_layouts/book.liquid) is
  the chrome (top bar, sidebar, footer).
- Styling is a single stylesheet, [`src/assets/book.css`](src/assets/book.css).

Chapter sources stay in the parent directory — do not edit Markdown here.

## Commands

```bash
npm install
npm run build       # -> _site
npm run dev         # local server on :8080
npm run typecheck
npm run lint
```

## Deploy (Cloudflare Pages)

Create a Pages project from the `lucapette/code` repository:

- Root directory: `leading-developers/site`
- Build command: `npm ci && npm run build`
- Build output directory: `_site`
- Custom domain: `leading-developers.lucapette.me`

Pushes to `main` rebuild it, same as the main site.

## Notes

- PDF/EPUB generation is parked. The old `bin/` + Pandoc pipeline still exists in
  the parent directory but is not used here.
- The one Mermaid diagram loads Mermaid from jsDelivr on the pages that need it.
