# Image sourcing

Where to find images for covers and articles, how to choose one, and what to
record. The cover formats and treatments live in
[post-cover-variants.md](post-cover-variants.md); this document is about
finding the raw material.

## The rule

1. **Use the article's own images first.** If a post already has a diagram or a
   picture, compose the cover from it rather than finding a new one.
2. **Otherwise pick a public-domain or CC0 work.** The institution must say so
   explicitly — an API flag or an open-access mark, not a guess from the
   artist's death date.
3. **One series, one visual language.** The cover series is pre-1900 prints and
   CC0 photographs, all printed as one ink (`#232830`) on the card surface
   (`#fffdf8`). A new series can choose a different language, but decide it once
   and write it down.
4. **The subject has to read without the caption.** A writing post gets a
   writer, not a dancer. A metaphor that needs explaining is a wrong image.
5. **Record where every image came from.** Object ID, source URL, maker, date,
   licence, and the crop/treatment. The credits table in
   [post-cover-variants.md](post-cover-variants.md) is the model.

No AI-generated images, no stock photos, no “found on Google/Pinterest” images,
and no images whose licence is unclear or non-commercial/no-derivatives.

## Where to search

### Open-access APIs with clean CC0 flags (no key)

These five are wired into the Go `find-images` tool in
[`tools/find-images`](../../../tools/find-images). They expose the licence as a
boolean/field and serve high-resolution originals. The first three are
encyclopedic collections; the last two are for modern photography.

| Collection                                                             | Licence signal                                                  | API                                                                                                           | Original image                                                    | Notes                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [The Met](https://www.metmuseum.org/art/collection)                    | `isPublicDomain: true`                                          | [Collection API](https://metmuseum.github.io/) — `v1.1/search` is paginated; v1 search was retired 2026-10-01 | `primaryImage` on `objects/{id}`                                  | Search `hasImages=true`; object lookup returns metadata and original image URL. Prints live in department `9` (Drawings and Prints).                                                                                                                                                                                          |
| [Art Institute of Chicago](https://www.artic.edu/collection)           | `is_public_domain: true`                                        | [API](https://api.artic.edu/docs/) — `api.artic.edu/api/v1/artworks/search`                                   | IIIF: `artic.edu/iiif/2/{image_id}/full/!3000,3000/0/default.jpg` | Search with `q` and `fields=id,title,image_id,artist_display,date_display,medium_display,is_public_domain`; IIIF requests need an `AIC-User-Agent` header with a contact URL (the finder sends one). AIC's IIIF allowlist rejects `full/full`; `!3000,3000` fits the image inside 3000px without upscaling smaller originals. |
| [Cleveland Museum of Art](https://www.clevelandart.org/art/collection) | `share_license_status: "CC0"`                                   | [Open Access API](https://openaccess-api.clevelandart.org/) — `openaccess-api.clevelandart.org/api/artworks/` | `images.print.url` (large) or `images.full.url` (TIFF)            | Add `cc0=1&has_image=1`; `images.web.url` is the preview. Strong for prints, drawings, and non-Western collections.                                                                                                                                                                                                           |
| [Wikimedia Commons](https://commons.wikimedia.org/)                    | `extmetadata.LicenseShortName` — only `CC0` and `public domain` | [MediaWiki API](https://www.mediawiki.org/wiki/API:Search) — `generator=search` + `imageinfo`                 | `imageinfo.url` (original)                                        | Modern photography and high-resolution scans. Most photographs there are CC BY-SA, which the filter drops, so modern CC0 subjects can be thin. CirrusSearch sometimes answers "too busy"; the finder retries.                                                                                                                 |
| [Openverse](https://openverse.org/)                                    | `license=cc0,pdm`                                               | [API](https://api.openverse.org/v1/images/)                                                                   | `url`                                                             | Aggregates Flickr and other sources. Flickr results are usually 1024px, below the cover minimum; `excluded_source=stocksnap` keeps stock photography out. Expect the size check to reject many.                                                                                                                               |

The search results are ranked by each museum's relevance; always open the
object page and confirm the open-access/CC0 mark there before committing.

### More institutions (key or manual check)

| Collection                                                                                                       | Access                                  | Rights check                                                       | Good for                                                           |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| [Rijksmuseum](https://www.rijksmuseum.nl/en/collection)                                                          | Data API key; website                   | Object marked public domain / downloadable                         | Dutch prints, drawings, and the Rembrandt corpus                   |
| [Smithsonian Open Access](https://www.si.edu/openaccess)                                                         | Search API via `api.data.gov` key       | CC0 flag in the record                                             | Portraits, photographs, scientific illustrations, objects          |
| [Library of Congress](https://www.loc.gov/pictures/)                                                             | JSON API, no key                        | Per-item Rights field — only “No known restrictions”/public domain | Historical prints, maps, photographs                               |
| [Wellcome Collection](https://wellcomecollection.org/search/images)                                              | Catalogue/IIIF API                      | PDM/CC0 in image metadata                                          | Medicine, science, natural history                                 |
| [Europeana](https://www.europeana.eu/en/search)                                                                  | API key                                 | Rights statements — filter reusable                                | Discovery across European museums; follow the source               |
| [Getty Open Content](https://www.getty.edu/art/collection/)                                                      | Website; API key for the collection API | Open Content marked CC0                                            | Photographs, prints, drawings, antiquities                         |
| [National Gallery of Art](https://www.nga.gov/artworks)                                                          | Website; API key for open data          | Open access images marked CC0                                      | American and European prints/drawings                              |
| [NYPL Digital Collections](https://digitalcollections.nypl.org/)                                                 | API token                               | Public domain flag                                                 | Historical prints, photographs, maps                               |
| [Internet Archive](https://archive.org/) / [Biodiversity Heritage Library](https://www.biodiversitylibrary.org/) | Search/download                         | Per-item; many are public domain, some are not                     | Book illustrations, natural-history plates                         |
| [The Public Domain Review](https://publicdomainreview.org/)                                                      | Curated index                           | Follow the link to the holding institution                         | Ideas and starting points; use the source institution for the file |

For the Met specifically, the object endpoint is
`https://collectionapi.metmuseum.org/public/collection/v1/objects/{id}` and the
search endpoint is
`https://collectionapi.metmuseum.org/public/collection/v1.1/search?q={query}&hasImages=true&limit=20`.
Search pagination uses `offset`/`limit`; v1.1 is Elastic-backed and capped per
page, so ask for another page rather than expecting every ID at once.

### Photographs

Public-domain and CC0 photographs are a second lane, not a different look:
grayscale, levels, paper `#fffdf8`, ink `#232830`, 2400×1800 4:3. Use one when a
place or a period needs a real camera rather than a print; a modern city, for
example, is better served by a photograph than by an engraving of a coach.

- [Wikimedia Commons](https://commons.wikimedia.org/): filter
  `extmetadata.LicenseShortName` to `CC0` / `Public domain`. The original file is
  on the file page. Commons search can return “too busy”; listing a known
  photographer's uploads with `list=allimages&aiuser=…` is a reliable fallback.
- [Flickr](https://www.flickr.com/): confirm the licence on the photo page —
  CC0 or Public Domain Mark only. The default `_b` URL is 1024px; the page's
  size list often exposes `_h`, `_k`, `_3k`, `_4k`, `_5k`, and sometimes `_o`.
  Use the largest size that actually downloads at that resolution, and verify
  it with `sips`/`identify` rather than trusting the label.
- [Library of Congress](https://www.loc.gov/pictures/): “No known restrictions”
  only; strong for cities and documentary work.
- [Smithsonian Open Access](https://www.si.edu/openaccess),
  [NYPL Digital Collections](https://digitalcollections.nypl.org/),
  [Europeana](https://www.europeana.eu/en/search): as above, verify the rights
  statement on the source page.

No Unsplash, Pexels, or other stock photography, even when it is free: the
licence is not CC0 and the images read as stock. No AI-generated photographs.

### Query tips

- Search for the thing, the role, and the medium: `writing master`, `chess
players`, `compass`, `water mill`, `violin player`, `etching`, `woodcut`.
- Try older spellings: `water-mill` / `watermill`, `writing master` / `scribe`.
- A named series is useful for consistency: the watermill and the compass are
  two plates from _Nova Reperta_. If a collection has a good series, pick two
  or three from it rather than unrelated images.
- Prefer works made before 1900, usually from the long-dead printmaking
  traditions (etching, engraving, woodcut, lithograph). Check the medium line
  so a painting or a photograph of an object does not slip in.
- Look for at least 2000px on the long edge for a 2400×1800 master (more if
  you plan to crop tightly). Museum originals are usually 2500–8000px; the
  preview/thumbnail is not enough for the final cover.
- For photographs, search the place and the everyday (`Berlin U-Bahn`,
  `Kreuzberg street`), not the monument; check the licence on the photo page,
  and use the largest size the page exposes. A 1024px preview is not a master.

## Finding candidates

The Go tool in [`tools/find-images`](../../../tools/find-images) searches the
keyless CC0 collections in parallel, downloads the originals into a fresh temp
directory, verifies each file with `sips`, and writes a local contact sheet. The
sheet always splits the results in two groups, photographs and artworks, because
they take different cover treatments: photographs are the modern/camera group,
artworks are the paintings, prints and drawings that become plates. An empty
group is shown as empty rather than hidden, so a thin modern result is visible.
Nothing it downloads is committed.

```sh
cd tools/find-images
go run ./cmd/find-images -q "writing master" -source met,artic,cleveland -limit 10
go run ./cmd/find-images -q "running shoes" -source commons,openverse -limit 8
```

- `-q` — the query (required).
- `-source` — `met`, `artic`, `cleveland`, `commons`, `openverse`, a
  comma-separated list, or `all` (default).
- `-limit` — candidates per source, 1–20 (default 8).
- `-jobs` — maximum concurrent requests, 1–32 (default 6).
- `-min-edge` — flag files below this long edge (default 2000px).
- `-out` — output directory (default a new temp directory under `$TMPDIR`).

The tool prints the temp directory and writes:

- `index.html` — a static contact sheet split into photographs and artworks;
  open it in a browser and compare the works side by side. There is no shortlist
  UI yet.
- `candidates.json` — full metadata, including `imageUrl` (large original),
  `pageUrl`, licence, maker, local `file`, and the `width`/`height` measured by
  `sips`.
- `*.jpg` (or the source's format) — the downloaded originals, named by source,
  object ID, and title.

`sips` is a hard dependency (macOS): the tool checks for it at startup and
measures every download with `sips -1 -g pixelWidth -g pixelHeight` rather than
trusting the API's size fields.

The finder only includes records already flagged public domain/CC0, but the
flag is a starting point, not a licence review. Open the object page for every
shortlisted candidate.

For institutions not wired into the finder, search their site/API and download
the original to `.image-candidates/<query-slug>/` by hand; the rest of the
workflow is the same.

## Choosing one

Write the brief before looking at candidates. Keep it to a few lines; it stops
the search from drifting into “nice old picture” territory.

```text
Post:
Brief: one sentence, the one thing the image must say.
Where it appears: shelf tile 4:3 / card 16:10 / hero 16:9 / archive row 2:3.
Must read at: 118–140px wide without a caption.
Rights: CC0 or public domain, verified on the object page.
Series treatment: existing series / new series — ink, paper, crop rules.
Shortlist:
Chosen:
Rights checked on: YYYY-MM-DD (source page URL)
```

Then, from the contact sheet:

1. Shortlist **3–5** works. More than five is a sign the brief is too vague.
2. Judge them as thumbnails, not as full-page scans: open the contact sheet and
   look at the grid from a distance. Can you tell what the article is about at a
   glance?
3. Check the frame. A 4:3 tile, a 16:9 hero, and a 2:3 archive row all crop the
   same master; keep the subject in the middle and make sure a 4:3 crop still
   fills the tile. A portrait print that leaves half the tile as empty paper is
   the wrong composition even if it is the right picture.
4. Compare ink weight with the neighbours. If three tiles are dense engravings
   and one is a pale sketch, the pale one looks unfinished. Either pick another
   work or adjust the levels deliberately as part of the series treatment.
5. Confirm the rights and the resolution on the object page; note the exact
   object ID and licence wording.
6. Download the large original for the chosen work (`.image-candidates/<query>/`
   or `/tmp/`) and compose the cover. Keep the crop/zoom/levels note with the
   cover or in the series docs so the result can be reproduced.

## Recording provenance

Add the chosen work to the credits table where its series is documented (for
covers: [post-cover-variants.md](post-cover-variants.md)). One row per post:

| Field       | Example                                                                       |
| ----------- | ----------------------------------------------------------------------------- |
| Post        | `On writing`                                                                  |
| Work        | `Portrait of Lieven Willemsz van Coppenol, Writing Master (the larger plate)` |
| Maker       | `Rembrandt van Rijn`                                                          |
| Date        | `1658`                                                                        |
| Source      | The Met Open Access, object `377218`                                          |
| Licence     | `CC0` (confirmed on the object page)                                          |
| Source page | `https://www.metmuseum.org/art/collection/search/377218`                      |
| Treatment   | crop box, zoom, levels, ink/paper                                             |

Keep the source page URL rather than a direct image URL alone: the object page
is the thing a future reader (or a future you) can verify. If a future image
uses CC BY instead of CC0, it also needs a visible credit on the post or on the
[credits page](../src/credits/credits.md); CC0/Public Domain works do not
legally require it, but we still document them.

For a photograph, record the photographer, the date taken (not just the upload
date), the photo page, the licence wording, the original dimensions, and the
crop/levels/treatment. A 2015 CC0 photograph is a valid cover even though the
maker is alive; the explicit licence is what makes it usable.

## Adding a new source to the finder

The adapters live in
[`tools/find-images/internal/finder`](../../../tools/find-images/internal/finder).
Add a source name to `AllSources` in `candidate.go`, a `search…` function that
returns `[]Candidate`, and a case in the switch in `search.go`. Keep the rules
the same for every adapter:

- include only records whose licence flag is CC0/public domain;
- store the original image URL in `imageUrl`, not a thumbnail;
- store the object/artwork page in `pageUrl`;
- make the record fail loudly rather than silently dropping the licence check.

Run `go test -race ./...`, `go vet ./...`, and `golangci-lint run ./...` in
`tools/find-images`.

## Verification checklist

- [ ] Institution page says CC0 / public domain (or the API flag is `true`),
      and the object ID matches the one recorded.
- [ ] Maker is long dead / work is pre-1900 unless a current open-access
      licence explicitly covers it.
- [ ] The original is large enough for the master and has no watermark or
      modern overlay.
- [ ] For a photograph: the photo page says CC0/PD, the photographer is credited,
      and the master comes from the largest available size (not the 1024px
      preview).
- [ ] The crop works on every surface: shelf tile, card, hero, archive row.
- [ ] Light and dark mode both read; the treatment matches the rest of the
      series.
- [ ] Credits row links to the object page and names the licence.
- [ ] `npm run typecheck && npm run build` pass before committing.
