# find-images

Find public-domain / CC0 image candidates for articles and covers. Searches The
Met, the Art Institute of Chicago, the Cleveland Museum of Art, Wikimedia
Commons, and Openverse in parallel, downloads the originals into a temp
directory, verifies every file with `sips`, and writes a contact sheet to
browse.

The museum sources are strong for prints and photographs up to the early 20th
century. Wikimedia Commons and Openverse are there for modern subjects, where a
2010s office, street, or runner is the point. Both are filtered to CC0 and
public-domain marks only; Commons photographs are often CC BY-SA and get
dropped, so modern queries can return few candidates.

This replaces the old `web/lucapette/scripts/find-images.ts` script. It is a
research tool: the licence flag gets you a candidate, not a licence review.
Open the object page before using anything.

## Requirements

- Go 1.27+
- macOS, because `sips` is a hard dependency. The tool refuses to run without
  it: every downloaded file is measured by `sips`, not trusted from an API
  field or a filename.

## Usage

```sh
cd tools/find-images
go run ./cmd/find-images -q "writing master" -limit 8
```

Or build the binary first:

```sh
make build
./bin/find-images -q "writing master" -limit 8
```

The tool prints the output directory. It defaults to a fresh directory under
`$TMPDIR`; use `-out` to keep a specific one.

```text
Candidates:    /var/folders/.../find-images-123456/
Contact sheet: /var/folders/.../find-images-123456/index.html
Metadata:      /var/folders/.../find-images-123456/candidates.json
```

## Flags

| Flag         | Default | Meaning                                                                         |
| ------------ | ------- | ------------------------------------------------------------------------------- |
| `-q`         |         | Search query; required.                                                         |
| `-source`    | `all`   | `met`, `artic`, `cleveland`, `commons`, `openverse`, comma-separated, or `all`. |
| `-limit`     | `8`     | Candidates per source, 1–20.                                                    |
| `-jobs`      | `6`     | Maximum concurrent requests, 1–32.                                              |
| `-min-edge`  | `2000`  | Mark files below this long edge as too small for a cover.                       |
| `-out`       | temp    | Output directory.                                                               |

## Output

- The original image for each candidate, named by source, object ID, and title.
- `candidates.json` — full metadata, including source page, original URL, local
  file, measured width and height, and the `tooSmall` flag.
- `index.html` — a static contact sheet, split into photographs and artworks.
  The split follows the medium: photographic processes (albumen, gelatin silver,
  salted paper, daguerreotype, inkjet) are photographs; everything else is an
  artwork. Commons and Openverse do not return a medium, so they default to
  photographs. Both groups always render, empty or not. No shortlist UI yet;
  open it and look at the pictures, then open the object pages for the ones
  worth keeping.

## How the search works

- All requested sources are queried concurrently.
- The terminal prints per-source counts and a photographs/artworks breakdown
  before downloading.
- The Met's search returns IDs, so its object records are fetched with a bounded
  worker pool (`-jobs`).
- AIC and Cleveland return metadata and image URLs in one request.
- Wikimedia Commons uses the MediaWiki `generator=search` API and keeps only
  CC0 and public-domain records. CirrusSearch answers "too busy" under load, so
  the adapter retries with a short backoff; files above 60MB are skipped.
- Openverse is queried with `license=cc0,pdm` and `excluded_source=stocksnap`.
  Its Flickr results are commonly 1024px, which the size check flags.
- Transient failures (429/5xx, gateway timeouts, "too busy") are retried up to
  four times; other errors fail the source.
- Downloads also run through the worker pool, then each file goes through
  `sips -1 -g pixelWidth -g pixelHeight`.
- A failing source is reported but does not discard the other sources.

The adapters only keep records whose licence flag is explicitly CC0 / public
domain. They store the large original in `imageUrl` and the object page in
`pageUrl`.

## Development

```sh
make test   # go test -race ./...
make lint   # go vet ./... && golangci-lint run ./...
make build
```

The adapters live in `internal/finder`. A new source implements a
`search…` function returning `[]finder.Candidate`, then joins the switch in
`internal/finder/search.go`.
