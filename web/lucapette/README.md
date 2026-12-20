# lucapette.me

Personal website built with 11ty. Serves as my blog (writing), notes, reading
tracker, and the landing page for my book.

## Stack

- **11ty 3** - Static site generator
- **Liquid** - Templating engine
- **TypeScript** - Shortcodes, filters, and build scripts
- **PostCSS + esbuild** - CSS/JS bundling
- **Prettier** - Code formatting
- **markdown-it** - Markdown parsing in shortcodes

## Project Structure

```
src/
├── _collections/     # Eleventy collections (writings, notes, tags, redirects)
├── _filters/         # Liquid filters (dates, assets, covers, slugs)
├── _includes/        # Page includes (head, navigation, footer, feed)
├── _layouts/         # Page templates (base, page, list-page, section)
├── _preprocessors/   # Content preprocessors (drafts)
├── _shortcodes/      # Custom Liquid shortcodes
├── assets/           # Static assets (CSS, JS, images)
│   └── notes/
│       └── reading/  # Reading note covers (books)
├── leading-developers/ # Book landing page (/leading-developers/)
├── notes/            # Notes organised by category
├── tags/             # Tag pages template
├── writing/          # Blog posts (writing.11tydata.js sets layout + permalink)
├── 404.liquid        # Not found page
├── redirects.liquid  # Stubs for legacy URLs
└── *.liquid          # Page templates (index, writing, notes, tags, feed, sitemap, llms.txt)
```

## Content

### Writing (Blog)

Articles in `src/writing/*.md` (or directories with `index.md` for image-heavy
posts) with frontmatter:

- `title` - Article title
- `date` - Publication date
- `tags` - Array of tags
- `draft` - Set to true to exclude from build
- `favourite` - Mark as favorite
- `aliases` - Old URLs that should redirect here

### Notes

Notes organized by category (e.g., `src/notes/programming/`). Each note has
frontmatter:

- `title` - Note title
- `date` - Creation date (optional; undated notes sort by title)
- `lastUpdatedAt` - Date of the last real edit (`YYYY-MM-DD`). Orders the
  latest notes on the home page and renders as "Updated <month year>"; it is
  not a publication date, so it does not put the note in the feeds.
- `tags` - Array of tags
- `author` - Author (if referencing external content)

### Reading

Notes on books I've read. Each book is a separate markdown file in
`src/notes/books/` with frontmatter containing book metadata (author, ISBN,
etc.). The body contains quotes and commentary organized by page numbers. Covers
live in `src/assets/notes/reading/`.

### Footnotes

Markdown footnotes use the usual `[^1]` references and `[^1]: text`
definitions, via `markdown-it-footnote`. Labels become stable anchors
(`#fn-cover`, `#fnref-cover`), so a note can also be linked from template.

A cover can explain its own provenance and the reason it was chosen with
`coverNote` in front matter:

```yaml
coverNote: >-
  The cover is ... in
  [The Metropolitan Museum of Art](https://www.metmuseum.org/) (CC0).
```

The layout renders a "Learn more about this cover" link under the article hero
and adds `coverNote` to the end of the notes list. The label `cover` is reserved
for this.

### Article table of contents

Article pages with at least two `h2` headings get a left-hand "On this page"
table of contents on screens 1280px and wider. It includes `h2`-`h4` headings
and updates the active item as you scroll.

Long articles may keep an inline table of contents for narrower screens and
print. Wrap its Markdown list in the paired `inlineToc` shortcode; it is hidden
on desktop where the sidebar takes over.

### Legacy URLs

`aliases` in writing frontmatter generates a redirect stub page and a
`_redirects` rule for every old URL. Tag pages are slugified; the old
space-bearing tag URLs redirect too. See
[`src/_collections/redirects.ts`](src/_collections/redirects.ts).

## Shortcodes

- `{% book %}` - Embed book cover with link to The StoryGraph
- `{% image %}` - Optimized image with srcset
- `{% lucide %}` - SVG icon
- `{% message %}` - Callout box
- `{% inlineToc %}` - In-body table of contents, kept for narrow screens and print
- `{% leaddevbook %}` - Leading Developers book card
- `{% typestream %}` - TypeStream embed

## Collections

- `writings` - All blog posts sorted by date
- `writingsByYear` - Blog posts grouped by year
- `favouriteWritings` - Favorited posts
- `relatedWritings` - Posts with matching tags
- `notes` - All notes sorted by title
- `recentNotes` - Notes sorted by `lastUpdatedAt`, newest first
- `notesByCategory` - Notes grouped by category
- `tagList` - All unique tags
- `tagPosts` - Posts grouped by tag
- `redirects` - Legacy URLs (aliases + old tag URLs)

## Dev

```bash
npm install
npm run build
npm run dev
npm run typecheck
npm run lint
npm run prettier:write
npm run writing:new
```

`npm run build` sets `NODE_ENV=production`; only then are the sitemap, feed and
Open Graph URLs absolute (in development they stay relative).

The image candidate finder is a Go tool in
[`tools/find-images`](../../tools/find-images).

## Docs

- [Palette](docs/palette.md) — the Wave Rider light/dark colours and contrast
  notes.
- [Post covers](docs/post-covers.md) — one optional cover per post, its crops
  and the book montage recipe.
- [Image sourcing](docs/image-sourcing.md) — where to find public-domain images,
  the candidate finder, and the selection workflow.

## Deployment

Pushes to `main` are built by Cloudflare and served from `_site`; a working
`npm run build` is the only contract. There is no CI in the repository.

The book's free web edition lives in
[`/web/leading-developers/site`](/web/leading-developers/site) and deploys separately to
<https://leading-developers.lucapette.me>.

## Credits

See [src/credits/credits.md](src/credits/credits.md) for a list of tools and
libraries used.
