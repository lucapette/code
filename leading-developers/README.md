# Leading Developers

A comprehensive guide to engineering leadership, published as an ebook and a
free web edition.

Practical insights into engineering leadership across six key areas:

- People management
- Team culture
- Communication strategies
- Process design
- Team organization
- Personal sustainability

## Layout

- `0-introduction.md` … `7-appendix.md` — the book, one file per chapter. This is
  the single source of truth; everything else is generated.
- [`site/`](site/) — the free web edition, an Eleventy site served at
  <https://leading-developers.lucapette.me>. See [site/README.md](site/README.md).
- `bin/`, `filters/`, `assets/`, `metadata.yml`, `Makefile` — the Pandoc pipeline
  that builds the PDF and EPUB. `package.json` holds the one CSS step it needs.

`npm` is the only package manager in this directory, and `package-lock.json` is
the lockfile.

## The free web edition

The book is available at <https://leading-developers.lucapette.me>. It is built from the
chapter files above: each chapter is split at `##` into one page per section,
and page paths keep the old mdBook URLs (`/people.html`,
`/people/hiring.html`, …) so links in the PDF and EPUB editions keep working.

## Ebook

The ebook is sold through Gumroad: <https://gum.co/leading-developers>.

## PDF and EPUB

Generated from the same Markdown with Pandoc:

```bash
npm install && npm run css   # styles, needed by both
make pdf                     # -> leading-developers-YYYY-MM-DD.pdf
make epub                    # -> leading-developers-YYYY-MM-DD.epub
```

Both targets need `pandoc`; `make pdf` also needs `weasyprint` and the
`mermaid-filter` executable, and the CSS step needs `postcss-cli`. The generated
files are gitignored.

## License

[MIT](/LICENSE) Copyright (c) [Luca Pette](https://lucapette.me)
