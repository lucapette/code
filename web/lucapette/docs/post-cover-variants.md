# Post cover variants

A post has one cover file, reused everywhere. The surfaces have incompatible
aspect ratios, so CSS crops the same image in very different ways. This document
defines the two cover variants every post should have and the rules for
composing them.

Decided 2026-12-13: two variants, wide and tall, with the ratios below.

This is a spec. The templates and [`covers.js`](../src/_data/covers.js) still
read the single legacy cover; the migration is described at the bottom.

## Today's surfaces

| Surface      | Where                                          | Ratio                      | Rendered             | Variant |
| ------------ | ---------------------------------------------- | -------------------------- | -------------------- | ------- |
| Post card    | `.post-card .post-visual` (`post-card.liquid`) | 16:10 desktop, 16:9 mobile | 360×225              | wide    |
| Article hero | `.article-visual .post-visual` (`page.liquid`) | 21:8 desktop, 16:9 mobile  | 760×290              | wide    |
| Archive row  | `.post-row-visual` (`post-row.liquid`)         | 2:3                        | 64×96 desktop, 48×72 | tall    |
| Social card  | `head.liquid` (`og:image`)                     | 1.91:1 crop                | 1200×630-ish         | wide    |

[`post-visual.liquid`](../src/_includes/post-visual.liquid) currently reads
`covers[slug]`; `.post-visual img` is `object-fit: cover; object-position: top
center`.

## The problem in numbers

`cover` means the visible fraction of the source after the CSS crop.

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

The book covers are ImageMagick montages of the individual covers in the post
folder. The 2022 post documents the original process:
`montage *.jpg -tile 8x -geometry '300x+1-1' cover.jpg` (see
[`src/writing/the-books-i-read-in-2022/index.md`](../src/writing/the-books-i-read-in-2022/index.md)).
The 2025 cover uses 5 columns.

Use 300×450 tiles (2:3) with 8px gaps. `-geometry` fits each cover inside its
tile and preserves its aspect ratio; it does not crop.

### Tall

- 5 columns × 5 rows (25 covers max); curate if the year has more.
- Montage: 1532×2282.
- Fit inside 1000×1500, center, pad with `#f7f3eb`:

```sh
montage *.jpg -tile 5x -geometry '300x450+8+8' -background '#f7f3eb' /tmp/tall.jpg
magick /tmp/tall.jpg -resize '1000x1500' -gravity center \
  -background '#f7f3eb' -extent 1000x1500 cover-tall.jpg
```

### Wide

- 9 columns × 2 rows (18 covers).
- Montage: 2764×908.
- Center-crop to 2520×960; the central 5 columns are the card safe area, the
  outer columns are bleed:

```sh
montage $(ls *.jpg | head -18) -tile 9x -geometry '300x450+8+8' \
  -background '#f7f3eb' /tmp/wide.jpg
magick /tmp/wide.jpg -gravity center -background '#f7f3eb' \
  -extent 2520x960 cover-wide.jpg
```

Check: the central 5 columns should be centered at x = 494…2026, exactly inside
the 1536-wide safe area.

For 2025 (25 covers): all 25 can go in the tall; use 18 for the wide. For 2024
(45) and 2023 (84), curate the tall to 25; the wide always takes 18.

## Everything else

- **Illustrations / diagrams:** draw a 21:8 wide and a 2:3 tall; do not stretch
  or blindly crop the existing 16:9 art. For the tall, zoom into a meaningful
  detail or use a simplified mark; at 64px the subject must still read.
- **Generated visuals:** unaffected. They are CSS, not images, and scale to any
  frame.

## Wiring (when we implement)

- Rename/extend `covers.js` to emit `covers[slug].wide` and `covers[slug].tall`
  with their own `src`, `srcset`, `width`, `height`, and `og`.
- Keep `covers[slug].legacy` as the fallback until every post has both variants.
- Add a `variant` argument to `post-visual.liquid`:
  - cards and article hero: `wide`
  - archive rows: `tall`
  - fallback: legacy
- In `head.liquid`, use `wide.og` for `og:image` / `twitter:image`.
- Change `.post-visual img` to `object-position: center`. The `top center` was
  a workaround for portrait covers in landscape frames; the variants remove it.
- Use per-surface `sizes`:
  - card: `(max-width: 767px) 100vw, 360px`
  - hero: `(max-width: 767px) 100vw, 760px`
  - row: `96px` (or `(max-width: 767px) 48px, 64px`)
- Generate widths per variant; don't upscale the tall:
  - wide: 480, 960, 1440, 2520 (use 2520×960 JPEG for `og:image`, so the
    1.91:1 crop is at least 1834×960)
  - tall: 96, 192, 480

## Migration order

1. **2025 books:** build both variants, wire the pipeline, and verify every
   surface. This is the reference implementation.
2. **2022–2024 books:** reuse the recipe; curate the tall to 25 covers.
3. **Comprehension Debt / Programming in the age of AI:** draw both
   compositions from the existing 16:9 art.
4. **Remaining posts with covers:** one post at a time.
5. **Remove the legacy fallback** once no post needs it.

## Checklist

- [ ] Card at 1280 and 390: no cover cut mid-cover; full safe area visible.
- [ ] Article hero at 1280 and 390: the wide composition reads as a banner.
- [ ] Archive row at 64×96: the tall variant reads as a texture.
- [ ] Light and dark mode: the mat/padding does not look broken.
- [ ] `npm run typecheck && npm run build`.
- [ ] Social preview: the central 16:10 is inside the 1.91:1 crop.

## Open questions

- Mat color: paper `#f7f3eb` in both themes, or transparent WebP so the CSS
  surface shows through?
- Keep the hero at 21:8, or move it to 16:10 and make the wide variant
  full-frame? 21:8 gives the hero its cinematic band; 16:10 would make the card
  and hero share one crop.
- Generate variants at build time from one source, or commit both JPGs?
