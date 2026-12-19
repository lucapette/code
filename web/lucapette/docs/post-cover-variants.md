# Post cover variants

A post cover lands on surfaces with incompatible aspect ratios, so CSS crops the
same image in very different ways. Each post gets two variants instead: a wide
one for cards and article heroes, and a tall one for archive rows.

Status (2026-12-19): 28 of the 65 writing posts have a cover. Only the four book
posts have both variants; the five Highlight plates, the 17 archive covers and
the two AI posts still use a single 4:3 or 16:9 file as a fallback. The
[migration order](#migration-order) and the [cover backlog](#cover-backlog) are
at the bottom.

## Surfaces

| Surface      | Where                                                    | Ratio                                              | Rendered                | Variant |
| ------------ | -------------------------------------------------------- | -------------------------------------------------- | ----------------------- | ------- |
| Shelf tile   | `.highlight-tile .post-visual` (`highlight-tile.liquid`) | 4:3                                                | 140×105                 | wide    |
| Post card    | `.post-card .post-visual` (`post-card.liquid`)           | 16:10 desktop, 16:9 mobile                         | 360×225                 | wide    |
| Article hero | `.article-visual .post-visual` (`page.liquid`)           | 21:8 desktop (16:9 for legacy covers), 16:9 mobile | 760×290, 760×428 legacy | wide    |
| Archive row  | `.post-row-visual` (`post-row.liquid`)                   | 2:3                                                | 64×96 desktop, 48×72    | tall    |
| Social card  | `head.liquid` (`og:image`)                               | 1.91:1 crop                                        | 1200×630-ish            | wide    |

[`post-visual.liquid`](../src/_includes/post-visual.liquid) takes a `variant`
argument. Cards and article heroes request `wide`; archive rows request `tall`.
[`covers.js`](../src/_data/covers.js) fills a missing variant from the legacy
cover, so a post can migrate one at a time. Images use
`object-fit: cover; object-position: center`.

## The problem in numbers

`cover` means the visible fraction of the source after the CSS crop, with the
legacy single-file setup.

| Cover                        | Source    | Ratio | Card       | Hero       | Row        |
| ---------------------------- | --------- | ----- | ---------- | ---------- | ---------- |
| Books 2025                   | 1510×2440 | 0.62  | 39% height | 24% height | 93% height |
| Books 2024                   | 2400×2958 | 0.81  | 51% height | 31% height | 82% width  |
| Books 2023                   | 2114×5940 | 0.36  | 22% height | 14% height | 53% height |
| Books 2022                   | 2416×2904 | 0.83  | 52% height | 32% height | 80% width  |
| Comprehension Debt           | 2752×1536 | 1.79  | 89% width  | 68% height | 37% width  |
| Programming in the age of AI | 2752×1536 | 1.79  | 89% width  | 68% height | 37% width  |

Portrait covers fail the landscape surfaces; landscape covers fail the archive
row. One file cannot do both.

## Variant 1: wide

**File:** `src/assets/covers/<slug>-wide.jpg`  
**Master:** 2520×960 (21:8)  
**Used by:** cards, article hero, social card.

The wide master is the article hero's 21:8 ratio. Every landscape surface is
narrower than 21:8, so `object-fit: cover` always keeps the full height and
crops the sides:

| Surface               | Visible width |
| --------------------- | ------------- |
| Article hero 21:8     | 100%          |
| Social 1.91:1         | 73%           |
| Mobile card/hero 16:9 | 68%           |
| Card 16:10            | 61%           |

**Safe area:** central 1536×960 (16:10), i.e. x = 492…2028. Put every essential
element there. The outer 19.5% on each side is bleed. The card shows exactly the
safe area; the hero shows the whole banner.

**Rules:**

- Compose for the full 21:8 height; it is never cropped vertically.
- Keep text, faces, diagrams, and the main subject inside the central 16:10.
- The side bands can bleed, fade, or repeat; do not put meaning there.
- Do not rely on `object-position: top`; the composition should be centered.

## Variant 2: tall

**File:** `src/assets/covers/<slug>-tall.jpg`  
**Master:** 1000×1500 (2:3)  
**Used by:** archive rows (and any future portrait slot).

The archive row is exactly 2:3, so this variant is shown without cropping.

**Rules:**

- Compose for 2:3; do not letterbox a landscape illustration.
- For book montages, contain the montage and pad with the paper color; never
  crop a cover.
- At 64×96 the thumbnail is a texture, not a reading surface: a curated 25-book
  grid is enough; the full set stays in the post.

## Book posts

The book covers are montages of the individual covers in each post folder. The
2022 post documents the original ImageMagick process:
`montage *.jpg -tile 8x -geometry '300x+1-1' cover.jpg` (see
[`src/writing/the-books-i-read-in-2022/index.md`](../src/writing/the-books-i-read-in-2022/index.md)).

The two variants are generated by
[`scripts/build-book-covers.ts`](../scripts/build-book-covers.ts):

```sh
npm run covers:books
```

It selects covers evenly across the alphabetical list, so every year gets a
representative mix:

- **wide**: 5 covers, a legible shelf of five. The middle three are the card
  safe area; the outer two are bleed.
- **tall**: 25 covers in a 5×5 grid, the year's library as texture.

The surfaces have different jobs, so the two variants deliberately show
different numbers of covers. Both are regenerated from the post folders; do not
hand-edit the JPGs.

### Wide recipe

- 5 columns × 1 row of 500×750 tiles with 8px gaps.
- Montage: 2532×750.
- Pad to 960 tall with 105px of paper above and below, then center-crop 6px on
  each side to exactly 2520×960.
- The paper is `#fffdf8`, the card surface, not the page. The wide cover also
  leads a post card, and a page-coloured mat makes the image area disappear into
  the card's surroundings, so the card looks shorter than its neighbours.

ImageMagick equivalent, after choosing the five covers (the script picks them
evenly across the list):

```sh
montage $(ls *.jpg | head -5) -tile 5x -geometry '500x750+8+8' \
  -background '#fffdf8' /tmp/wide.jpg
magick /tmp/wide.jpg -background '#fffdf8' -gravity center \
  -extent 2532x960 -crop 2520x960+0+0 +repage cover-wide.jpg
```

### Tall recipe

- 5 columns × 5 rows (25 covers max); curate if the year has more.
- Montage: 1532×2282.
- Choose up to 25 covers, then fit the montage inside 1000×1500, center, and pad
  with `#fffdf8`:

```sh
montage $(ls *.jpg | head -25) -tile 5x -geometry '300x450+8+8' \
  -background '#fffdf8' /tmp/tall.jpg
magick /tmp/tall.jpg -resize '1000x1500' -gravity center \
  -background '#fffdf8' -extent 1000x1500 cover-tall.jpg
```

## Highlight plates

The five Highlight posts had no imagery of their own, so their covers are
public-domain works from The Metropolitan Museum of Art's Open Access collection
(CC0), recomposed as ink on the card surface (`#fffdf8`). See
[image-sourcing.md](image-sourcing.md) for where to look for candidates and the
selection workflow.

| Post                                   | Work                                                                                                                                  | Artist             | Date     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------- |
| On writing                             | [Portrait of Lieven Willemsz van Coppenol, Writing Master (the larger plate)](https://www.metmuseum.org/art/collection/search/377218) | Rembrandt van Rijn | 1658     |
| My Programming Principles              | [Heavenly Scene with the Gods of Olympus Surrounding a Chess Board](https://www.metmuseum.org/art/collection/search/734167)           | John Carwitham     | 1723–41  |
| Getting Started With Kafka Streams     | [The Invention of the Watermill](https://www.metmuseum.org/art/collection/search/659729)                                              | Jan Collaert I     | ca. 1600 |
| My Engineering Management Values       | [The Invention of the Compass](https://www.metmuseum.org/art/collection/search/659663)                                                | Jan Collaert I     | ca. 1600 |
| An illiterate guide to classical music | [Leopold Mozart playing the violin](https://www.metmuseum.org/art/collection/search/371966)                                           | J. A. Friedrich    | 1756     |

Each 2400×1800 (4:3) cover is a full-bleed crop of the print, composed for the
shelf tile rather than mounted on a canvas. The same file serves every surface:

- the 4:3 shelf tile shows it whole;
- legacy covers get a 16:9 article hero, which crops the top and bottom; a post
  whose subject sits high sets `coverPosition` in front matter (`On writing`
  uses `center top`) so the hero keeps it;
- the 2:3 archive row takes a centre slice, like any legacy cover.

The scans are cropped and levelled, their paper mapped to the card surface
(`#fffdf8`), and the ink alpha-composited in one colour (`#232830`). The crop,
zoom and levels are chosen per plate so five works from different books read as
one set at 140px; a denser print gets a lighter gamma, a pale one a darker
gamma. Normalising the paper is what lets the portrait plates (Rembrandt,
Mozart) fill the tile without a grey scan rectangle.

These posts set `coverStyle: plate` in front matter. Plate covers add
`post-visual--plate`, which is the hook for series-specific styling; at present
it has no theme override, so a plate looks the same in light and dark mode. An
earlier dark-mode treatment inverted the image and screen-blended it onto the
page; it read as a negative print and was removed on 2026-12-14. The bright
paper tile on the dark page is accepted as part of the print look.

Each plate post also carries the work's maker, date, Met object link, licence,
and the reason it was chosen in `coverNote`. The article layout renders a
"Learn more about this cover" link under the hero that jumps to that footnote;
the note's backref returns to the link.

## Archive covers

The backfill of older posts uses the same 2400×1800 (4:3) master, so the archive
keeps one shape. The treatment follows the source: prints and press negatives are
converted to the plate — grayscale, levels, paper `#fffdf8`, ink `#232830` — while
colour sources keep their colour, both photographs and paintings. The master is
composed for the 4:3 tile; the 16:9 article hero crops the top and bottom, and the
2:3 archive row takes a centre slice. Plate covers set `coverStyle: plate`; a
colour cover carries only a `coverNote`, so it gets no `post-visual--plate` hook
and needs no CSS of its own. Either way the "Learn more about this cover" link
works exactly as it does for the Highlights.

Sources are institutional CC0 or public-domain material, with one attributed
exception: the Go cover's gopher is CC BY 4.0 and composed with an original
board, as noted in its `coverNote` and below.

Two Years Abroad is the exception: it is a 2015 photograph printed as a plate
before the colour rule existed. The five Highlight plates remain plate-only
because all five sources are prints. A portrait print whose composition cannot
survive a 4:3 crop is mounted whole on the card paper instead, with its paper
normalised to `#fffdf8` so the sheet blends into the card; the hiring and
journaling covers are the first such mounts.

| Post                                                 | Work                                                                                                                                         | Maker                     | Date           | Source                                            | Licence       |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | -------------- | ------------------------------------------------- | ------------- |
| Two Years Abroad                                     | [Berlin U-Bahn](https://www.flickr.com/photos/85825630@N00/21832483759)                                                                      | Nicolas Vigier            | 2015           | Flickr, 4936×3296 original                        | CC0           |
| What I'm learning with journaling                    | [Young Woman Writing Calligraphy](https://www.metmuseum.org/art/collection/search/77874)                                                     | Kubo Shunman              | 1793           | The Met, 4000×3002 original                       | CC0           |
| What I think about when programmers talk about speed | [Tour de France 1928, stage 11, peloton at Sète](https://commons.wikimedia.org/wiki/File:Tour_de_France_1928_Etape_11_Peloton_S%C3%A8te.jpg) | Agence Rol                | 1928           | Gallica/BnF via Commons, 8333×5709 original       | Public domain |
| My experience with Kanban                            | [FANUC R-2000iB AtWork](https://commons.wikimedia.org/wiki/File:FANUC_R2000iB_AtWork.jpg)                                                    | Unknown                   | 2008           | Wikimedia Commons, 3264×2332 original             | Public domain |
| Some notes about one-on-ones                         | [Talking It Over](https://www.metmuseum.org/art/collection/search/11758)                                                                     | Enoch Wood Perry          | 1872           | The Met, 3811×2888 original                       | CC0           |
| A few words about hiring                             | [The competition at the conservatory: At the 79th audition](https://www.metmuseum.org/art/collection/search/757127)                          | Honoré Daumier            | 1870           | The Met, 2967×3648 original                       | CC0           |
| The real power of journaling                         | [Woman Reading](https://www.artic.edu/artworks/29292)                                                                                        | Rembrandt van Rijn        | 1634           | Art Institute of Chicago, 2459×3000 original      | CC0           |
| All I have done wrong running a product team         | [The Scream](https://www.artic.edu/artworks/17229)                                                                                           | Edvard Munch              | 1895           | Art Institute of Chicago, 2197×3000 original      | CC0           |
| Tmux and I in 2017                                   | [Composition (No. 1) Gray-Red](https://www.artic.edu/artworks/65821)                                                                         | Piet Mondrian             | 1935           | Art Institute of Chicago, 2182×2250 original      | CC0           |
| My experience with standups                          | [Circle Dance](https://www.artic.edu/artworks/80244)                                                                                         | David Teniers the Younger | 1635/68        | Art Institute of Chicago, 3000×2373 original      | CC0           |
| My experience with Go                                | [Go Gopher](https://go.dev/brand) behind a Go board drawn for the cover                                                                      | Renee French (gopher)     | —              | go.dev official 465×619 SVG; original 19×19 board | CC BY 4.0     |
| The Appeal of Static Typing                          | [Wooden Moveable Type](https://clevelandart.org/art/1924.973)                                                                                | Unknown (China, Nigur)    | probably 1800s | Cleveland Museum of Art, 3400×2596 original       | CC0           |
| Utility Modules Aren't Useful                        | [Yellow-Red-Blue](https://www.centrepompidou.fr/fr/ressources/oeuvre/cEpEKE)                                                                 | Wassily Kandinsky         | 1925           | Centre Pompidou via Commons, 4780×3074 original   | Public domain |
| Estimation Done Right                                | [De Eéne Heemskerk](https://www.rijksmuseum.nl/en/collection/RP-P-OB-89.905)                                                                 | J.M. Schmidt Crans        | 1868           | Rijksmuseum, 5524×7124 original                   | Public domain |
| The Appeal of Monorepo                               | [Composition with Red, Yellow, and Blue](https://www.clevelandart.org/art/1967.215)                                                          | Piet Mondrian             | 1927           | Cleveland Museum of Art, 3352×3400 original       | CC0           |
| How to structure a monorepo                          | [Composition with Red, Yellow, and Blue](https://www.clevelandart.org/art/1967.215)                                                          | Piet Mondrian             | 1927           | Cleveland Museum of Art, 3352×3400 original       | CC0           |
| They are called streaming data "pipe"lines... right? | [Sewer Pipe for New Water Pollution Control Plant in Jamaica Bay](https://catalog.archives.gov/id/547880)                                    | Arthur Tress              | 1973           | National Archives, 3000×2039 original             | Public domain |

Two Years Abroad: 4:3 centre crop from the 4936×3296 original, levels 1.5–99.5,
gamma 1.0, before mapping to ink and paper.

What I'm learning with journaling: 4:3 crop from the 4000×3002 original
(600,560–3400,2660), levels 90–220, gamma 1.0, before mapping to ink and paper.

What I think about when programmers talk about speed: the source is wider than
4:3, so the crop is full height and 7612 wide from the 8333×5709 original,
centred. Levels 53–233, gamma 0.95, before mapping to ink and paper. The press
negative's number (`Rol 130632`) and the editor's mark in the sky are kept: they
are the archive, not damage to retouch.

My experience with Kanban: 4:3 centre crop, full height, 3109 wide from the
3264×2332 original (77px off each side). Autocontrast at a 0.5% cutoff and a 4%
saturation lift, no duotone. The press photo's control panel, stencilled
`K20-410 STATION CONTROL PANEL`, is legible at 1:1 and stays in the frame.

Some notes about one-on-ones: 4:3 crop from the 3811×2888 original
(150,200–3600,2788), no duotone. The first painting in the archive, and the
reason the colour rule now names paintings: an ink plate flattened the barn's
lamplight, which is what makes the two figures read as a private conversation
rather than two men in costume. The crop trims the ceiling beam and keeps the
horse, the barrel, and the chair in the frame.

A few words about hiring: the lithograph is a vertical sheet (2967×3648), so a
4:3 crop would have to drop either the singer or the judges. It is mounted whole
instead: the engraved frame (2368×2808 at 260,468–2628,3276) is scaled to 1640
tall and centred on the 2400×1800 card surface, with the sheet's paper
normalised to `#fffdf8` so the mount disappears into the card. Levels 42–232,
gamma 1.0, before mapping to ink and paper. The 16:9 hero and 16:10 card trim
the top and bottom frame lines but keep the singer, the judges' faces and arms,
and the vertical borders; the 2:3 archive row centres on the performer and the
middle judges.

The real power of journaling: the Rembrandt etching is mounted whole for the
same reason. The full sheet (2459×3000) is scaled to 1640 tall and centred on
the 2400×1800 card surface at 528,80. Levels 30–215, gamma 1.0, before mapping
to ink and paper. `coverPosition: center 35%` lifts the 16:9 and 16:10 crops
enough to keep Rembrandt's signature and date at the top and the open book at
the bottom; the 2:3 archive row centres on the reader and the book.

All I have done wrong running a product team: the 1895 lithograph is a vertical
print, so the 4:3 master takes a landscape band from the printed image
(80,1100–2120,2630), full width, keeping the figure, the two friends, and the
bridge; the top of the sky and the bottom of the bridge are trimmed. The
2040×1530 band is scaled to 2400×1800. Levels 40–225, gamma 1.0, before mapping
to ink and paper. The 16:9 hero and 16:10 card centre on the face; the 2:3
archive row centres on the face and the bridge.

Tmux and I in 2017: the painting is nearly square (2182×2250), so the 4:3
master takes a full-width band from the bottom (0,614–2182,2250), keeping the
red pane and the signature and cutting the top grey field. The 2182×1636 band
is scaled to 2400×1800. No duotone; the painting stays in colour.
`coverPosition: center bottom` is required because the 16:9 hero and 16:10 card
would otherwise crop the red pane at the bottom; the 2:3 archive row takes the
centre slice, which keeps the grid and the red pane.

My experience with standups: 4:3 crop from the 3000×2373 original
(400,500–2800,2300), keeping the ring, the barn, and the seated musician and
trimming the left bench and the right edge of the scene. The crop is 2400×1800
at native size, no scaling. Levels 30–160, gamma 1.0, before mapping to ink and
paper. `coverPosition: 58% 60%`: the x offset keeps the ring in the 2:3 archive
row instead of the empty barn, and the y offset keeps the dancers' feet in the
16:9 hero while leaving the barn roof.

My experience with Go: the first composed cover and the first CC BY (not CC0)
source in the archive. The official Go Gopher (`front.svg`, 465×619) was
rendered at 850px high, then scaled to 94% with the rest of the drawing and set
behind an original 19×19 Go board drawn as vector and rasterised at 2400×1800.
The 4:3 master sits on the card paper (`#fffdf8`); the whole composition fits
inside the centre 16:9 band (about y=294–1502 of 1800, with the board shadow
fading by about y=1524), so the 16:9 hero and 16:10 card keep the gopher's ears
and the board's front edge without a
`coverPosition`, while the 2:3 archive row's centre slice keeps the gopher and
the middle of the board. No plate treatment: the blue gopher and warm board
stay in colour. The gopher's CC BY 4.0 attribution, licence link, and note that
it was scaled and composed with a new board live in `coverNote`.

The Appeal of Static Typing: 4:3 crop from the 3400×2596 original
(0,23–3400,2573), trimming 23px top and bottom, then scaled to 2400×1800. No
levels, no duotone: a colour object photograph keeps its colour and has no
plate hook. No `coverPosition`: the block sits entirely inside the 16:9 hero
and 16:10 card centre crops, and the 2:3 archive row's centre slice keeps the
whole carved face of the block.

Utility Modules Aren't Useful: 4:3 crop from the 4780×3074 original
(442,78–4338,3000): the image is a framed photograph of the painting, so 78px
top and bottom clear the frame and wall, and the 4:3 width trims the sides;
the crop is scaled to 2400×1800. No levels, no duotone: a colour painting
keeps its colour and has no plate hook. The Commons file is a PD-Art
photograph of a public-domain work (Kandinsky died in 1944).
`coverPosition: "center 7%"`: a centred crop would slice the sun disc at the
top and the black dot at the bottom in the 16:9 hero and 16:10 card; the 7%
offset keeps the sun disc and nearly all of its halo in the hero (all of it in
the card), while the card ends just above the black dot. The 2:3 archive row
takes the centre slice, which keeps the sun disc, yellow panel, diagonal, and
checkerboards.

Estimation Done Right: 4:3 crop from the 5524×7124 original
(230,1972–5294,5770): the board, the formula, the figure and his shoes are
kept, while the sheet's header and the printed caption below the drawing are
trimmed; the 5064×3798 crop is scaled to 2400×1800. Levels 45–225, gamma 1.0,
before mapping to ink and paper. `coverPosition: "40% 12%"`: the x offset keeps
the figure and the whole blackboard in the 2:3 archive row, and the y offset
keeps the board's top rail and the formula in the 16:9 hero and 16:10 card,
trimming the legs; the 4:3 tile shows the whole figure down to the shoes.

The Appeal of Monorepo: the painting is nearly square (3352×3400), so a 4:3
crop would lose either the top red block or the bottom blue bar. It is mounted
whole instead: the paint surface (3070×3084 at 126,116–3196,3200) is scaled to
1160×1165 and centred at 620,317 on the 2400×1800 card paper (`#fffdf8`). No
levels, no duotone: the colour painting stays in colour and has no plate hook.
The 1160-wide mount fits inside the 1200-wide 2:3 archive row, so no
`coverPosition` is needed: the 16:9 hero and 16:10 card keep the whole
painting, and the archive row shows it with paper margins above and below.

How to structure a monorepo: a quarter-turn variation on the Appeal of Monorepo
painting, chosen to pair the two posts. The same 3070×3084 paint surface at
126,116–3196,3200 from the 3352×3400 original is scaled to 1160×1165, rotated
90° clockwise to 1165×1160, and centred at 617,320 on the 2400×1800 card paper
(`#fffdf8`). No levels, no duotone, no plate hook. The 1165-wide mount still
fits inside the 1200-wide 2:3 archive row, so no `coverPosition` is needed; the
blue bar is on the left, the red blocks at top right, and the yellow stripe
runs along the bottom.

They are called streaming data "pipe"lines... right?: 4:3 crop from the
3000×2039 original (173,28–2825,2017), scaled to 2400×1800. Autocontrast at a
0.5% cutoff and a 4% saturation lift, no duotone: a colour photograph keeps its
colour and has no plate hook. No `coverPosition`: the 16:9 hero and 16:10 card
centre crops keep the pipe, the worker, and the skyline, and the 2:3 archive
row's centre slice keeps the open mouth of the pipe, the worker, and the
buildings.

## Everything else

- **Illustrations / diagrams:** draw a 21:8 wide and a 2:3 tall; do not stretch
  or blindly crop the existing 16:9 art. For the tall, zoom into a meaningful
  detail or use a simplified mark; at 64px the subject must still read.
- **Generated visuals:** unaffected. They are CSS, not images, and scale to any
  frame.

## Wiring

- `covers.js` parses `<slug>-wide.jpg` and `<slug>-tall.jpg` into
  `covers[slug].wide` and `covers[slug].tall`, each with `src`, `srcset`,
  `width`, `height`, and `og`. A legacy `<slug>.jpg` fills whichever variant is
  missing, and `legacy: true` marks posts that have no purpose-built variants.
- `post-visual.liquid` accepts `variant`: cards and article heroes request
  `wide`, archive rows request `tall`; coverless posts fall back to generated
  visuals. Legacy image covers add `post-visual--legacy`, which gives them a
  16:9 article hero instead of the 21:8 banner. `coverStyle: plate` adds
  `post-visual--plate` for the dark-mode ink treatment; colour covers omit it.
  `coverPosition` in front
  matter sets the image's `object-position` on every surface, overriding the
  default center crop.
- `head.liquid` uses `wide.og` for `og:image` / `twitter:image`.
- `.post-visual img` uses `object-position: center`. The old `top center` was a
  workaround for portrait covers in landscape frames; the variants remove it,
  and `coverPosition` is the opt-in override for a particular cover.
- `sizes` per surface:
  - card: `(max-width: 767px) 100vw, 360px`
  - hero: `(max-width: 767px) 100vw, 760px`
  - row: `(max-width: 767px) 48px, 64px`
- Generated widths:
  - wide: 480, 960, 1440, 2520 (the 2520×960 JPEG is used for `og:image`, so
    the 1.91:1 crop is 1834×960)
  - tall: 96, 192, 480

## Migration order

1. ~~2025 books: build both variants, wire the pipeline, and verify every
   surface.~~ Done 2026-12-13.
2. ~~2022–2024 books: reuse the recipe.~~ Done 2026-12-13.
3. **Comprehension Debt / Programming in the age of AI:** draw both
   compositions from the existing 16:9 art.
4. **Highlight plates:** shipped as full-bleed 4:3 legacy plates, drawn for the
   shelf tile; draw wide and tall variants next time the set is edited.
5. **Archive covers (2014–2024):** the backfill uses the same 4:3 master;
   prints and press negatives get the ink/paper plate, modern photographs stay
   colour. Draw wide and tall variants once the set is stable.
6. **Any new post with a cover** ships both variants from the start.
7. **Remove the legacy fallback** once the Highlight plates and archive covers
   have both variants.

## Cover backlog

Chosen 2026-12-19: the next eight writing posts worth a cover, in order. Five
of them already have their own image to draw from; the rest need a sourced
CC0/public-domain work.

| #   | Post                                                        | Date       | Why                                                                 |
| --- | ----------------------------------------------------------- | ---------- | ------------------------------------------------------------------- |
| 1   | Leading Developers                                          | 2023-02-22 | The book post and the only gap on the engineering management shelf. |
| 2   | A Comparative Analysis of Kafka Streams and TypeStream      | 2024-01-12 | Newest post without a cover; one of two Kafka posts missing.        |
| 3   | HTTP endpoints with Kafka Streams Interactive Queries       | 2022-04-03 | Completes the Kafka set.                                            |
| 4   | Improving Fakedata Performance for Fun                      | 2022-10-17 | The last 2022 post without a cover.                                 |
| 5   | Building an activity tracker with Go, Grafana, and InfluxDB | 2017-02-23 | Has its own screenshot; starts the 2017 Go posts.                   |
| 6   | Writing integration tests for a Go CLI application          | 2017-05-18 | The 2017 Go testing tutorial.                                       |
| 7   | deloominator: a data visualization tool for SQL users       | 2017-05-30 | Project announcement with two screenshots to draw from.             |
| 8   | deloominator tech stack                                     | 2017-08-11 | Companion to 7; cover both in the same visual language.             |

The own art to start from: the event-driven architecture diagram (2), the
fakedata performance graph (4), the tracker screenshot (5), the two deloominator
screenshots (7) and the pandoc pipeline diagram (1).

If a series batch is preferred to singles: the six Vim for Rails Developers
posts plus Getting started with Vim (7, one visual language), the four React
posts, and tmux for rails developers (pairs with the covered Tmux and I in
2017).

Left coverless on purpose: the five 2011 book reviews and the POODR review, the
three IRB/pry posts, the four Rails how-tos, the two Docker posts, terraform and
github labels, and new-site — 17 posts.

## Verification

Book posts, 2026-12-13:

- [x] Card at 1280 and 390: the middle three covers are legible.
- [x] Article hero at 1280 and 390: the five-cover strip reads as a banner.
- [x] Archive row at 64×96: the 5×5 grid reads as a texture.
- [x] Light and dark mode: the paper mat reads as a print border.
- [x] `npm run typecheck && npm run build`.

Highlight plates, 2026-12-14:

- [x] Shelf at 1280, 900 and 390 in light and dark mode: full-bleed plates keep
      their weight, with the next tile peeking on mobile.
- [x] Article hero at 1280 and 390: the subject survives the 16:9 crop
      (`On writing` uses `coverPosition: center top`).
- [x] Archive rows at 64×96: the centre slice still reads as the artwork.
- [x] Light and dark mode: plates keep their printed paper and ink in both
      themes.
- [x] `npm run typecheck && npm run build`.

Two Years Abroad (first archive cover), 2026-12-14:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the train and the
      waiting figures.
- [x] Archive row at 64×96: the centre slice reads as a train front.
- [x] Light and dark mode: the duotone renders the same in both; the paper tile
      stays bright on the dark page, by design.
- [x] "Learn more about this cover" jumps to the note; the backref returns to
      the caption.
- [x] `npm run typecheck && npm run build`.

What I'm learning with journaling, 2026-12-14:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the figure, desk, and
      brush.
- [x] Archive row at 64×96: the writer and the sheet of paper still read at
      small size.
- [x] Light and dark mode: the plate renders the same in both; the paper tile
      stays bright on the dark page, by design.
- [x] "Learn more about this cover" jumps to the note; the backref returns to
      the caption.
- [x] `npm run typecheck && npm run build`.

What I think about when programmers talk about speed, 2026-12-15:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the leading group and
      the receding line.
- [x] Archive row at 64×96: the centre slice reads as a pack of riders.
- [x] Home card at 1280 (the plate swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the plate renders the same in both.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

My experience with Kanban (first colour archive cover), 2026-12-15:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the near arm, the body
      panel, and the station panel.
- [x] Archive row at 64×96: the centre slice keeps the yellow arms legible
      against the grey plant.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: colour stays colour on both; no plate treatment.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

Some notes about one-on-ones (first painting), 2026-12-15:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps both faces, the horse,
      and the barrel.
- [x] Archive row at 64×96: the centre slice keeps the listening figure against
      the barn wall.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the painting stays in colour on both; no plate hook.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

A few words about hiring, 2026-12-15:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the whole singer and the
      judges' faces and arms.
- [x] Archive row at 64×96: the centre slice keeps the singer above the judges.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the plate renders the same in both; the paper tile
      stays bright on the dark page, by design.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

The real power of journaling, 2026-12-15:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps Rembrandt's signature,
      the reader, and the open book.
- [x] Archive row at 64×96: the centre slice keeps the bent head and the book.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the plate renders the same in both; the paper tile
      stays bright on the dark page, by design.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

All I have done wrong running a product team, 2026-12-15:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the face, the top of the
      head, and the bridge.
- [x] Archive row at 64×96: the centre slice keeps the face and the bridge.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the plate renders the same in both; the paper tile
      stays bright on the dark page, by design.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

Tmux and I in 2017, 2026-12-15:

- [x] Article hero at 1280 and 390: the bottom-aligned 16:9 crop keeps the grid
      and the red pane.
- [x] Archive row at 64×96: the centre slice keeps the black cross and the red
      pane.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the painting stays in colour on both; no plate hook.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

My experience with standups, 2026-12-16:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the ring, the barn, and
      the seated musician.
- [x] Archive row at 64×96: the 58% x offset keeps the ring rather than the
      empty barn.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the plate renders the same in both; the paper tile
      stays bright on the dark page, by design.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

My experience with Go, 2026-12-16:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the gopher's ears and
      the whole board.
- [x] Archive row at 64×96: the centre slice keeps the gopher and the middle of
      the board, stones included.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the cover stays in colour on both; no plate hook.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

The Appeal of Static Typing, 2026-12-16:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the whole block.
- [x] Archive row at 64×96: the centre slice keeps the carved face of the block.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop).
- [x] Light and dark mode: the photograph stays in colour on both; no plate hook.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

Utility Modules Aren't Useful, 2026-12-17:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the sun disc and halo,
      the yellow panel, blue disc, and checkerboards.
- [x] Archive row at 64×96: the centre slice keeps the sun disc, yellow panel,
      pink mass, diagonal, and checkerboards.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop):
      keeps the sun disc and halo whole and drops the bottom black dot.
- [x] Light and dark mode: the painting stays in colour on both; no plate hook.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

Estimation Done Right, 2026-12-18:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the board's top rail,
      the formula, the figure's head and raised hands, and the desk.
- [x] Archive row at 64×96: the 40% x offset keeps the whole figure, both
      elbows, and the blackboard in the slice.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop):
      keeps the whole blackboard and the figure's back down to the knees.
- [x] Light and dark mode: the plate renders the same in both; the paper tile
      stays bright on the dark page, by design.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

The Appeal of Monorepo, 2026-12-19:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the whole painting.
- [x] Archive row at 64×96: the 1160-wide mount fits inside the centre slice;
      the red, yellow, and blue blocks all read.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop):
      keeps the whole painting.
- [x] Light and dark mode: the painting stays in colour on both; no plate hook;
      the card paper stays bright on the dark page, like the mounted sheets.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

How to structure a monorepo, 2026-12-19:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the whole rotated
      painting.
- [x] Archive row at 64×96: the 1165-wide mount fits inside the centre slice;
      the red, yellow, and blue blocks all read in their new positions.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop):
      keeps the whole painting.
- [x] Light and dark mode: the painting stays in colour on both; no plate hook;
      the card paper stays bright on the dark page, like the mounted sheets.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

They are called streaming data "pipe"lines... right?, 2026-12-19:

- [x] Article hero at 1280 and 390: the 16:9 crop keeps the pipe's open mouth,
      the worker, and the skyline.
- [x] Archive row at 64×96: the centre slice keeps the dark mouth, the orange
      body, the worker, and the buildings.
- [x] Home card at 1280 (the cover swapped into a card to check the 16:10 crop):
      keeps the pipe, the worker, and the skyline.
- [x] Light and dark mode: the photograph stays in colour on both; no plate hook.
- [x] "Learn more about this cover" jumps to the note; the backref returns.
- [x] `npm run typecheck && npm run build`.

## Open questions

- Keep the hero at 21:8, or move it to 16:10 and make the wide variant
  full-frame? 21:8 gives the hero its cinematic band; 16:10 would make the card
  and hero share one crop.
- Generated JPGs are committed and refreshed by `npm run covers:books`. Should
  the script run at build time instead?
