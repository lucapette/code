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
  the single source of truth; everything else is generated or legacy.
- [`site/`](site/) — the free web edition, an Eleventy site served at
  <https://leading-developers.lucapette.me>. See [site/README.md](site/README.md).
- `web/` — legacy React landing page for the retired `leadthe.dev` domain. The
  landing page now lives on the website at
  <https://lucapette.me/leading-developers/>.
- `bin/`, `filters/`, `theme/`, `book.toml`, `assets/` — the old mdBook + Pandoc
  pipeline. Parked: it is not used by the web edition and needs `mdbook`,
  `mdbook-mermaid`, `pandoc` and Node.js (`npm run css`) to run.

`npm` is the only package manager in this directory: the lockfiles are
`package-lock.json`, and the `yarn.lock` files are gone.

## The free web edition

The book is available at <https://leading-developers.lucapette.me>. It is built from the
chapter files above: each chapter is split at `##` into one page per section,
and page paths keep the old mdBook URLs (`/people.html`,
`/people/hiring.html`, …) so links in the PDF and EPUB editions keep working.

## Ebook

The ebook is sold through Gumroad: <https://gum.co/leading-developers>.

## Legacy formats

PDF and EPUB are generated from the same Markdown via the old Pandoc pipeline
(`make pdf`, `make epub`). The web version used to come from mdBook and is now
built by `site/` instead.

## License

[MIT](/LICENSE) Copyright (c) [Luca Pette](https://lucapette.me)
