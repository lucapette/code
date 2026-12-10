# Website + book review — 2026-12-09

Scope: `web/lucapette` (lucapette.me), `leading-developers` (the book), and the
live deployment. Evidence gathered with `npm run build`, `typecheck`, `prettier`,
`npm outdated`/`audit`, live HTTP probes, registry RDAP, and a link crawl of the
built output. No source files were modified for the review itself.

## TL;DR

The site builds and deploys (push to `main` → Cloudflare, `npm run build`). What
is broken is invisible: no 404 page, so every bad URL returns the homepage with a
200; the book domain is gone to a parking service; tags/notes are ~80% done;
dependencies are pinned to a version with a critical advisory.

## 1. Site status

| | state |
|---|---|
| Stack | Eleventy 3.1.2, TypeScript, Liquid, PostCSS + esbuild |
| Content | 66 writings, 10 notes, 41 generated tag pages, 126 pages |
| Build | `npm run build` ✅ (~6s, 130 files); `typecheck` ✅; `prettier --check` ❌ 6 files |
| CI | none (no `.github/`) |
| Activity | 142 commits Feb 2026 (Hugo→11ty migration), 7 Mar, 7 Apr, 1 Jun, 1 Aug |
| Deploy | Cloudflare, auto on push to `main`; config not in repo |
| Missing pages | no `404.html`; no `/tags/` index |

**Soft 404s.** Unknown paths — and missing `.js`/`.css` — return `200` + the
homepage (14 KB). The host also 308s `/tags/ai` → `/tags/ai/`, which looks like
Workers static assets with an SPA fallback. Adding a `404.html` is the fix on
Pages; on Workers it needs `not_found_handling = "404-page"`.

## 2. The book

**The domain is gone.** RDAP: `leadthe.dev` is at Namecheap, created 2023-01-17,
**expires 2027-01-17**, last changed **2026-03-18**, transfer-locked, nameservers
`ns1/ns2.brainydns.com` (Bodis parking). It serves a 473-byte JS shell with a JWT
redirect and a `sid` cookie; `book.leadthe.dev` does the same; `ww547.leadthe.dev`
fails TLS. `.dev` is HSTS-preloaded, so it looks legitimate until it redirects.
Wayback shows `leadthe.dev` answering 200 in Jan 2026.

**Blast radius.** 12 built pages:
`src/_shortcodes/leading-developers.ts:12` (injected into 8 posts),
`src/hire/hire.liquid:43`, `src/writing/leading-developers.md:19,308,312`.
Sales still work: `gum.co/leading-developers` → `lucapette.gumroad.com` 200.

**Tooling.** The mdBook pipeline needs `mdbook` + `mdbook-mermaid` + `yarn`, none
of which are installed; the Ruby `bin/mdbookify` step rewrites links with Pandoc
filters; the React splash app (`web/`) is 2023-era (React 18, TS 4.9, Vite 4,
Bulma 0.9 vs 1.0). Content is small: 8 files, ~3.4k lines, 33 sections, **no
images**, 1 mermaid diagram, 5 cross-chapter links.

## 3. Notes and tags

**Notes** — 10 files in 4 categories; same count as the old Hugo site, so content
parity is complete. Problems: 7/10 notes have no `date`, so `notes()` sorts on
`NaN` (glob order) and `page.liquid:3` requires `date`, so note pages show no date
and no "in Category" link. Categories are four hand-written `index.liquid` files;
there is no `note:new` script.

**Tags** — pages are generated and correct, but orphaned:

- no `/tags/` index, yet sitemap, atom `scheme` and llms.txt all advertise it
  (→ soft-404 homepage);
- not in the nav; `_includes/feed.liquid` renders `#tag` as a span, not a link;
- no slugification: `/tags/engineering management/` puts raw spaces in sitemap
  `<loc>`, in `og:url` and in every href (each paying a 308);
- `tags/tag-page.liquid:9` computes an unused `posts`; titles capitalize to "Ai";
- `/tags/ai/` appears twice in the sitemap (`collections.all` + tag loop).

## 4. Dependencies

| package | current | latest | risk |
|---|---|---|---|
| @11ty/eleventy | **3.1.2 (exact pin)** | 3.1.8 | drags liquidjs 10.24.0 = 1 **critical** advisory (RCE, `root` bypass); also markdown-it high |
| postcss | 8.5.6 | 8.5.34 | high (sourceMappingURL file read) |
| @11ty/eleventy-img | 6.0.4 | 7.1.1 | major (sharp 0.33→0.36+) |
| esbuild | 0.27.3 | 0.28.2 | low |
| lucide-static | 0.563.0 | 1.89.0 | major |
| postcss-import | 16.1.1 | 17.0.1 | major |
| typescript | 5.9.3 | 7.0.2 | hold |
| others | prettier, tsx, @types/* | patch | routine |

Also: `markdown-it` is imported by two shortcodes but not declared (resolves via
eleventy); no `engines`/`packageManager`/`.nvmrc` on Node 26.13.1 (hence the
`module.register()` deprecation).

## 5. Link and SEO debt

- **17 articles have `aliases:` frontmatter and nothing reads it.** Every old
  Hugo URL (`/a-few-words-about-hiring`, …) returns the homepage with a 200.
- 6 internal links missing the `/writing/` prefix:
  `deloominator-tech-stack.md:17`, `getting-started-with-vim.md:111`,
  `vim-for-rails-developers-a-screencast-review.md:12`,
  `the-real-power-of-journaling.md:12`, `improving-irb-history.md:14`, and a
  scheme-less `flowtype.org` href in
  `webpack-in-development-and-semantic-ui-setup.md:34`.
- Atom `<updated>` = `collections.all[0].date` = **2011-01-24**
  (`feed.xml.liquid:11`) while the newest entry is 2026-04.
- Sitemap: all 127 `lastmod` = build date; 3 locs with raw spaces; 1 duplicate.
- `llms.txt` links `/hire/` (page is `/hire-me/`) and `/tags/`; omits `/`,
  `/writing/`, `/notes/` and the category indexes.
- Dead hosts in old posts: `twitter.github.com`, `rails.vim.tpope.net`,
  `flowtype.org`, `vim-scripts.org`, one Goodreads yearly-challenge 404, and 2
  legacy `twitter.com/#!/…` links (26 `twitter.com` links in total). All
  repointed, see §11 and §12.

## 6. Repo hygiene

- Root `README.md:19` says the site is **Hugo** and links `notes.lucapette.me`
  (NXDOMAIN).
- `web/lucapette/README.md` points reading notes at
  `src/assets/notes/reading/*.md` (now covers only) and calls `{% book %}`
  Goodreads (now StoryGraph).
- `eleventy.config.ts:73` copies `./src/static`, which no longer exists;
  `postcss.config.js` is dead config.
- ~1.8 MB of `.playwright-cli` page dumps (gitignored).
- Only dirty file in the monorepo: `timer/README.md` (+13), unrelated.

## 7. Decisions (2026-12-09)

1. Deployment is push-to-`main` → Cloudflare; a working `npm run build` is the
   contract. No server-side work.
2. `leadthe.dev` is not coming back; the landing page moves to
   `lucapette.me/leading-developers/`.
3. The free book gets its own subdomain, `leading-developers.lucapette.me`.
4. Changing tag URLs to slugs is fine, with redirects from the current ones.
5. The web book is rebuilt with Eleventy in `leading-developers/site/`, dropping
   mdBook/Ruby/Pandoc. Page paths keep the mdBook URLs (`/people.html`,
   `/people/hiring.html`). PDF/EPUB generation is parked, not deleted.

## 8. Work plan and progress

Done in this pass:

- [x] Review saved (this file).
- [x] Book: 11ty site in [`leading-developers/site`](leading-developers/site)
      (39 pages), landing page at `/leading-developers/`, all 12 built pages
      repointed, old Vite splash app marked legacy.
- [x] `404.html` + a `_redirects` file; HTML stubs for 18 legacy article URLs
      and the old space-bearing tag URLs.
- [x] Fixed the 6 internal links, llms.txt page list, atom `<updated>` (now the
      newest post), sitemap duplicates/spaces/`lastmod`.
- [x] Tags: slugified URLs, `/tags/` index (linked from tag pages, kept out of
      the main nav), article tag links fixed.
- [x] Notes: deterministic ordering without dates, category link always shown.
- [x] Deps: eleventy 3.1.8 (liquidjs critical advisory gone), postcss 8.5.34,
      declared `markdown-it`, prettier/tsx/plugin bumps, `engines` set.
- [x] Docs: root README, site README, book README.
- [x] Verified: both projects build, typecheck and `prettier --check` pass, 1,478
      internal links in the built site resolve.

Still open:

- [ ] `lucide-static` is held at 0.563: version 1.x dropped the `twitter`,
      `github` and `linkedin` brand icons the footer uses. Upgrading means
      inlining those three marks or swapping the icon package (§15).
- [ ] Mermaid in the PDF/EPUB build: `mermaid-filter` needs Chromium, and if it
      breaks the ebook cannot be regenerated. Ignored on purpose for now
      (2026-12-09). When it bites, the fix is a committed pre-rendered image or
      dropping the filter and letting the diagram go.

## 9. The Cloudflare build failure (2026-12-09)

`npm run build` failed on Cloudflare Pages for the book. Two independent causes,
both fixed:

- **Cloudflare builds with `NODE_ENV=production`, and npm reads that as
  `--omit=dev`.** Every build tool here is a devDependency, so `npm ci` installed
  14 packages and no `eleventy` binary at all: `npm run build` could not start.
  Fixed with a committed `.npmrc` (`include=dev`).
- **Three `yarn.lock` files** (`leading-developers/`, `leading-developers/web/`,
  `passata/`) left it ambiguous which package manager owns a directory, and
  `leading-developers/package.json` has no `build` script, so a yarn-detected
  build of that directory fails immediately. All three are gone: npm is the only
  package manager, and every `package.json` directory now has a committed
  `package-lock.json`.

Also simplified: the scripts no longer rely on Node's TypeScript support (only
present from 22.18 on). They register `tsx` through
`NODE_OPTIONS=--import=tsx`, so the installed Node version does not matter.

Verified with `NODE_ENV=production npm ci && npm run build` in a clean checkout
on Node 22.19 and 22.15: 39 pages, same output as before.

### Legacy landing page removed

`leading-developers/web/` was the React + Bulma landing page for `leadthe.dev`:
a Plausible script hardcoded to `data-domain="leadthe.dev"`, a table of contents
linking `https://book.leadthe.dev/…`, and the Gumroad CTA. The landing page now
lives at `lucapette.me/leading-developers/` and the book at
`leading-developers.lucapette.me`, so the app is deleted (git history keeps it).

The only behaviour that went with it is `?discount=CODE`, which rewrote the
Gumroad link to `gum.co/leading-developers/CODE`. Promo links can use that URL
directly.

## 10. Toolchain cleanup (2026-12-09)

`leading-developers/` now holds only what is live: the 8 chapter files, `site/`
for the web edition, and the Pandoc pipeline that builds the PDF and EPUB sold
on Gumroad.

Deleted:

- `theme/`, `book.toml`, `assets/mermaid.min.js`, `assets/mermaid-init.js` — the
  mdBook theme and its browser Mermaid bundle. The PDF uses `mermaid-filter`.
- `bin/mdbookify`, `bin/toc`, `bin/html`, `filters/html-links.lua` — the mdBook
  build, plus the Ruby generator that wrote a React `Toc.tsx` into the deleted
  `web/` app with `book.leadthe.dev` hardcoded in it. `bin/mdbookify` already
  pointed at `web/public/_redirects`, so it was broken before this pass.
- `toc.json`, `assets/example.md` — referenced by nothing.
- `book/` — stale mdBook output, untracked and gitignored.
- `Makefile`: the `toc` and `html` targets left with their scripts; the VS Code
  build task now runs `make all` instead of the removed `toc`.

`make pdf` and `make epub` were also broken: they run from the repository root,
where `source common` cannot resolve `bin/common`. Both scripts now `cd` to the
directory root, source `bin/common` by path and run under `set -e`.

Verified: `npm ci && npm run css` produces `assets/styles.css`, and Pandoc builds
an 82 KB EPUB with that stylesheet embedded. Two limits of this machine, not of
the pipeline: `mermaid-filter` needs Chromium, which the sandbox kills, so the
EPUB was verified with the filter removed; `weasyprint` is not installed, so
`make pdf` is untested.

## 11. Content and dependency pass (2026-12-09)

**Draft dropped.** `src/writing/my-product-development-principles.md` was
`draft: true` and never built, so deleting it removes no published URL and
breaks no inbound link; the only reference was this file.

**13 dead links repointed across 9 posts.**

| was | now |
|---|---|
| `flowtype.org` (×4) | `flow.org` |
| `flowtype.org/docs/third-party.html#using-flow-typed` | `github.com/flow-typed/flow-typed` |
| `rails.vim.tpope.net` (×3) | `github.com/tpope/vim-rails` |
| `vim-scripts.org` | `github.com/vim-scripts` |
| `twitter.github.com/bootstrap` (×3) | `getbootstrap.com` |
| `twitter.com/#!/user/…` (×2) | `twitter.com/user/…` |
| `www.twitter.com/g2d` | `twitter.com/g2d` |

Every replacement target was checked for a 200 before swapping, and every dead
host was checked for absence of a redirect. The one leftover sits in a code
block, not a link: `twitter.github.com/bootstrap/1.3.0/bootstrap.min.css` in
`twitter-bootstrap-on-rails.md` is a 2011-era snippet.

**Dependencies: 6 advisories → 0.**

- `js-yaml` 4.1.1 → 4.3.3 via `npm audit fix`: transitive through Eleventy, four
  DoS advisories gone, no breaking change.
- `@11ty/eleventy-img` 6.0.4 → 7.1.1 (sharp 0.35.6). No API change was needed in
  `image.ts`, `book.ts` or the `coverImage` filter.
- `esbuild` 0.27.7 → 0.28.2, which also dedupes with the copy `tsx` depends on.
- `postcss-import` 16.1.1 → 17.0.1.
- Held on purpose: `lucide-static` 0.563 (1.x dropped the brand icons) and
  `typescript` 5.9.3.

Proof the dependency work changed no output: a full build was snapshotted before
touching any package, and `diff -rq` against `_site` after every bump is empty.
Also `npm ci`, `npm run typecheck`, `prettier --check`, 155 files built, and all
internal `href`s in the 150 built pages resolve.

## 12. Dev/prod divergence and the last 404 (2026-12-09)

**The `head.liquid` TODO is answered and gone.** Production appended
`prism-nord.css` and `prism-line-numbers.css` to the stylesheet inside
`scripts/build.ts`, but the development branch never did, so `head.liquid` linked
both files raw whenever `node_env != 'production'` — the only use of the
`node_env` global. `buildCss` now assembles the same stylesheet for both builds;
the links, the `node_env` global and the two passthrough copies are gone, and the
raw files are no longer published. Production HTML changes only by two blank
lines, the CSS bundle keeps its hash and its 35 `.token` rules, and development
now serves `/assets/css/main.css` carrying the same rules.

**The 2022 reading page's Goodreads link was still a 404**, which §11 wrongly
claimed had been fixed. It now points at
`goodreads.com/user/year_in_books/2022/41861912` (verified 200), the page the
post describes.

**The book is live.** `leading-developers.lucapette.me` serves the Eleventy
build. Pages answers `/` and redirects the `.html` paths to extensionless ones
with a 307 while the canonical stays `.html`, so the links printed in the
PDF/EPUB editions keep resolving. The sitemap lists 35 URLs.

## 13. Outbound link audit (2026-12-10)

The link work in §5 and §11 only covered the hosts already known to be dead.
This pass fetched all **734 unique outbound `href`s** in the 150 built pages
(following redirects, with a browser user agent), and found 16 more.

27 requests answered 403 and are bot blocks, not rot: `vimdoc.sourceforge.net`
(15), `vimeo.com`, `stackoverflow.com`, `blog.hawkhost.com`,
`unix.stackexchange.com`, `tmux.sourceforge.net`, `ctags.sourceforge.net`,
`mutelight.org`, `influxdb.org`, `elizarov.medium.com`. Two answer 202 by
design (`chat.deepseek.com`, a DuckDuckGo query). Every other link returns 200.

**16 fixed**, each replacement fetched for a 200 first:

| was | now |
|---|---|
| `pry.github.com` | `pry.github.io` |
| `rdoc.info/github/banister/pry/…#Gist_integration` | `github.com/pry/pry#gist-integration` |
| `docs.docker.io/en/latest/reference/builder/#entrypoint` | `docs.docker.com/reference/dockerfile/#entrypoint` |
| `docs.docker.io/en/latest/use/working_with_links_names/` | `docs.docker.com/network/links/` |
| `docs.docker.io/examples/running_redis_service/` | `hub.docker.com/_/redis` |
| `drnicutilities.rubyforge.org` | `rubygems.org/gems/map_by_method` |
| `survivejs.com/webpack/handling-styles/loading/` | `survivejs.com/webpack/styling/loading/` |
| `react.semantic-ui.com/introduction` (×2) | `react.semantic-ui.com/` |
| `react.semantic-ui.com/collections/menu` | `…/collections/menu/` |
| `datasette.io/plugins/datasette-vega` | `github.com/simonw/datasette-vega` |
| `pragprog.com/titles/ppmetr/metaprogramming-ruby` | `pragprog.com/titles/ppmetr2/metaprogramming-ruby-2/` |
| `pragprog.com/book/bhtmux/tmux` | `pragprog.com/titles/bhtmux2/tmux-2/` |
| `pragprog.com/book/dnvim/practical-vim` | `pragprog.com/titles/dnvim2/practical-vim-second-edition/` |
| `museocapodimonte.beniculturali.it` | `capodimonte.cultura.gov.it` |
| `silkandspinach.net/2011/…faster-rails-controller-specs/` | 2022 Wayback snapshot |
| `lucapette.me/my-experience-with-kanban` (own site) | `/writing/my-experience-with-kanban/` |

Two of those were worse than a 404. `pragprog.com/book/dnvim/practical-vim`
silently lands on a Pragmatic Bookshelf **search results page**, so it looked
like a live link. `silkandspinach.net` is **squatted**: it 301s the article to
`ufa007s.site`, a gambling site, so every reader who followed it from the
sorcery post was sent there. That is the one link now pointing at an archive
instead of the live web.

Left alone on purpose: `http://docs.docker.io/reference/builder/` still 200s
through a redirect to `docs.docker.com/reference/dockerfile`.

**Nine are dead with no live successor** — every one of them is an author site,
book site or conference demo that simply went away, and every one has an
Archive.org snapshot:

| link | used by |
|---|---|
| `andreapavoni.com` | the Crafting Rails Applications review |
| `objectsonrails.com` | the PoodR notes |
| `rubybestpractices.com` | the Ruby Best Practices review |
| `tr3w.com` | the Rails 3 Way review |
| `twitter-bootstrap-on-rails.heroku.com` | the Bootstrap on Rails demo |
| `codeulatescreencasts.com/products/…` | the vim screencast review |
| `engineering.kapost.com/2016/01/…` | the webpack + semantic-ui post |
| `tammersaleh.com/posts/the-modern-vim-config-with-pathogen` | the Pathogen config post |
| `blog.carbonfive.com/2011/10/17/vim-text-objects-…` | Getting started with Vim |

These nine now point at their Archive.org snapshot, in each case the newest one
that actually served the page. The link text is unchanged, so the prose still
reads the same; only the destination is an archive.

While in there: the webpack post listed two of those articles as
`-[Organize…](…) -[How to better…](…)` on one line, with no space after either
dash, so it had been rendering as a paragraph with two literal hyphens instead
of a list since it was written. Now a real two-item list.

## 14. Notes are atemporal, feeds link their tags, CI (2026-12-10)

**Notes carry no dates, and no part of the site invents one.** Notes are
reference material, not a diary, so the ordering question in §8 is settled as
"there is no date to order by": `notes()` now sorts by title, and the three
notes that had one (`less-is-more`, `living-the-asian-century`,
`the-great-derangement`) had the *same* timestamp to the second —
`2024-01-12T06:12:55+01:00`, a bulk-import artefact — so those are gone too.

The atom feed was quietly fabricating dates for notes: Eleventy hands a page
its own file timestamp, so `kotlin` was published as `2026-02-16T21:21:01.640Z`,
which is a checkout artefact and changes whenever the file is touched or the
repository is cloned again. The feed now emits a note only if its frontmatter
carries a date somebody actually wrote, and no note does, so `atom.xml` goes
from 75 entries to 65 — the writings, in real date order. Notes remain on the
site, still reachable from `/notes/` and from their tags, and still render
"Published in …" plus their category.

**Tags in feeds are links.** A feed row used to be one `<a>` around everything,
so the tags inside it could only be spans: a link cannot live inside a link.
The row is now `<li class="entry">` with a title link and a sibling detail
block, which lets each tag render as `/tags/<slug>/`. The layout moved with it:
the flex row, padding and hover live on the `li` now, the title keeps the
ellipsis, and the compact/mobile rules follow the same structure. The cost is
that the whole row is no longer clickable — the title and the tags are.

**CI.** `.github/workflows/ci.yml` runs two jobs, `lucapette.me` and
`leading-developers`, each `npm ci` → `npm run lint` (typecheck + `prettier
--check`) → `npm run build`. Node comes from `.nvmrc` (22, added for the site;
the book already had one), dependencies are cached on each lockfile, and a new
push cancels the run it superseded. Actions are pinned to `checkout@v7` and
`setup-node@v7`, which are the current majors (verified against the releases
API, not assumed). Cloudflare still owns the deploy; CI is only a guard.

**PDF is still untested, EPUB still needs a workaround.** `pandoc` and
`mermaid-filter` are installed on this machine, but Chromium is not usable
under the sandbox and `weasyprint` is not installed at all, so `make pdf` has
never run end to end. Nothing in the repository changed for either.

## 15. The icon package (research only, 2026-12-10)

The footer's `github`, `twitter` and `linkedin` come from `lucide-static`, which
sits at 0.563 because 1.x dropped brand icons entirely: at 1.89.0
`icon-nodes.json` holds 2181 icons, none of them those three, and
`icons/github.svg` is a 404. `mail` and the eight other icons the site uses
(`menu`, `x`, `moon`, `sun`, `star`, `pen-tool`, `sticky-note`) are unaffected.

The constraint is bigger than the footer: the `{% lucide %}` shortcode is used
for **11** icons, four in the footer and seven elsewhere, so a replacement has
to cover all of them or alias them.

Candidates, verified against the registry and unpkg on 2026-12-10:

| package | latest | license | dl/wk | unpacked | brands | style | drop-in |
|---|---|---|---|---|---|---|---|
| `lucide-static` (pinned) | 0.563.0 | ISC | 2.5M | 42 MB | yes | stroke 2/24 | it is the source |
| `lucide-static` | 1.89.0 | ISC | — | 60 MB | **no** | stroke 2/24 | same data, brands gone |
| `@tabler/icons` | 3.56.0 | MIT | 6.8M | 12.6 MB | yes | stroke 2/24 | **yes**, same node tuple shape |
| `@iconify-json/lucide` | 1.2.165 | ISC | 1.9M | 0.7 MB | yes | stroke 2/24 | no, body strings |
| `@iconify-json/tabler` | 1.2.50 | MIT | 353k | 2.4 MB | yes | stroke 2/24 | no, body strings |
| `feather-icons` | 4.29.2 | MIT | 306k | 0.6 MB | yes | stroke 2/24 | partial, unmaintained since 2024-05 |
| `simple-icons` | 16.40.0 | CC0 | 3.0M | 16 MB | github only | filled | no |
| `bootstrap-icons` | 1.13.2 | MIT | 1.2M | 3.0 MB | yes | filled, 16px | no |
| `iconoir` | 7.12.2 | MIT | 69k | 7.1 MB | yes | stroke **1.5**/24 | no |
| `@primer/octicons` | 19.43.0 | MIT | 591k | 1.5 MB | github only | filled | no |
| `@fortawesome/free-brands-svg-icons` | 7.3.1 | CC-BY-4.0 AND MIT | 1.5M | 2.5 MB | yes | filled, 512 grid | no |

**Recommendation, if this is worth changing at all:** `@tabler/icons`, importing
`tabler-nodes-outline.json`. It is the same `{name: [["path", {d}]]}` data the
shortcode already renders, so `createSvg()` needs no change, and `brand-github`,
`brand-twitter`, `brand-linkedin` are there in the 24×24 stroke-2 language of
the rest. Two wrinkles: `pen-tool` and `sticky-note` do not exist under those
names (closest: `writing`, `note`), and `brand-linkedin` is the *boxed* mark
rather than lucide's bare "in", so LinkedIn changes shape while GitHub, Twitter
and mail only change by a hair. Install drops from 42 MB to 12.6 MB.

**Cheapest option, zero visual change:** `@iconify-json/lucide` (0.7 MB) still
carries all eleven names including the brands. It returns pre-rendered
`<g>…</g>` body strings instead of node tuples, so the shortcode needs a branch,
and it is a bet: the brands are there because the Iconify mirror lags upstream
lucide, and a regeneration can drop them.

Nothing here has been changed; the dependency stays at 0.563.0.

**Feather was tried and reverted (2026-10).** `feather-icons@4.29.2` matched the
style and cut the install from 42 MB to 1.7 MB, but it has not been published
since 2024-05-01 and depends on `core-js`, 15 MB of it that nothing here uses.
Trading one unmaintained dependency for another is not a fix, so the swap was
backed out (it is `e418dff` in the reflog if it is ever wanted again).

**Resolution (2026-12-10): lucide stays, upgraded, and the three marks are
vendored.** `lucide-static` moves 0.563.0 → 1.89.0, and
`src/_shortcodes/lucide.ts` merges the package's node map with
`src/_shortcodes/brand-icons.ts`, which carries the six SVG nodes for GitHub,
Twitter and LinkedIn exactly as lucide shipped them up to 0.563.0 (ISC, same
project, already credited). The pin is gone; the icon set can now move on its
own.

Verified against what production serves today, icon by icon: the four footer
marks are **byte-identical**, and so are `sticky-note`, `moon`, `sun` and
`mail`. `star` differs only by `2.123` → `2.12` in one arc radius, which is
invisible. `pen-tool` was genuinely redrawn upstream — same nib, rounder grip —
and is the one visible change, on the "Latest writing" heading.

Cost of staying on lucide: the package is the largest on the list at 60 MB
unpacked (it was 42 MB), which is only a `node_modules` concern. Nothing in the
browser bundle changes: icons are rendered at build time.

## 16. The homepage rhythm (2026-12-10)

The homepage read as one table rather than three blocks, and the typography
pass in `f90d0a8` is only half the reason. Its feed headings are the site's
only headings outside `.content` — `<main>` holds the sections directly — so
every heading rule in `content.css` misses them, `reset.css`'s `margin: 0` wins,
and the page's entire rhythm was `section { margin-bottom: 1rem }`. Measured at
1280px before the fix: a heading sat **0px** above its own list, and the gap to
the section above was **16px** — exactly what a row gives itself with its 8px
of padding. Nothing in the page said "a new block starts here".

What the typography pass changed on top of that: headings went from inherited
`line-height: 1.5` to `1.2`, so an h2 box shrank from 57.6px to 38.4px and the
three of them lost 19.2px of optical air each, and the measure dropped 780px →
680px (740 → 660 in the tablet range), which brought the date column up against
the longest titles.

**The fix, and why the space went above the headings.** Each section now owns
the list under it: `main > section` loses its bottom margin and the following
section takes `margin-top: 3.25rem`, so a heading is 52px from the previous
block and ~21px from its first row (10px margin plus the row's own padding), a
2.5:1 ratio instead of 1:1 inverted. Rows went from 45.8px to 52.2px
(`padding: 0.7rem 0.75rem`), and the list bleeds by its horizontal padding
(`margin-inline: -0.75rem`) so the row text lines up with the heading at x=300
instead of sitting 12px inside it; the bleed is off under 768px, where the
column is already 95% of the viewport. Dates get `tabular-nums`, and the hero's
gap went 1rem → 1.25rem, because 48px type on 1.2 leading was sitting 16px off
its own paragraph.

**`.year` had the same bug.** `/writing/` groups rows by year and `/notes/` by
category with `h2.year`, and the `h3.year` "See also" in two layouts — all
inside the article, all outside `.content`, all with zero margins, so the year
was welded to the row above and below it. They now get 2.5rem above and
0.625rem below; "See also" takes 1.25rem because the `<hr>` above it already
separates.

Two larger redesigns were built and previewed before this was chosen: a wider
760px index with ruled headings and tabular dates, and a front page with a lead
story (cover, description, date), uppercase section labels and tags under note
titles. Both are recorded here only as rejected: the complaint was spacing, and
this fixes the homepage and the three list pages in about fifteen lines.
