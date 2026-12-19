# Wave Rider palette

The site's light/dark palette (2026-12-19) is built from Luca's Mizuno Wave
Rider 30 running shoes: cool mesh white, midnight navy, the orange outsole and
the aqua midsole. The palette replaced the warm paper-and-terracotta scheme.

All values live in [`colors.css`](../src/assets/css/colors.css). The palette
uses `light-dark()` and follows the theme set in `theme-init.liquid`; keeping
both themes in one token also keeps the two schemes in step. The
`theme-color` meta tags and the JS theme switch use the matching backgrounds.

## Core tokens

| Token                 | Light     | Dark      |
| --------------------- | --------- | --------- |
| `--background-color`  | `#f4f7fa` | `#0d1b29` |
| `--background-raised` | `#ffffff` | `#142536` |
| `--background-soft`   | `#e9f0f6` | `#1b2e42` |
| `--background-deep`   | `#dce7f1` | `#22384f` |
| `--text-color`        | `#31495f` | `#d2dee9` |
| `--text-strong`       | `#0f2a42` | `#f3f8fc` |
| `--text-muted`        | `#52697e` | `#96aabd` |
| `--border-color`      | `#d2e0ec` | `#263d53` |
| `--border-strong`     | `#adc2d6` | `#3a556e` |
| `--accent-color`      | `#b9431e` | `#ff8b5f` |
| `--accent-soft`       | `#fce8de` | `#38241e` |
| `--link-color`        | `#0b6e88` | `#79d5e7` |
| `--link-hover`        | `#963416` | `#ffb18a` |

The light accent is a slightly deepened version of the shoe orange: the outsole
sample (`#e04f28`) is too light for small text on paper, while `#b9431e` clears
WCAG AA on both the page and card backgrounds. Dark mode uses a light orange
(`#ff8b5f`) and dark text on accent (`--on-accent`). The wordmark gradient,
ambient glow, section washes and nav-underline shadow are also tokens rather
than scattered literals.

The palette carries into the page furniture as well as the text. The home hero
and the Notes page use the aqua and orange wash tokens; the hero headline moves
from navy through aqua to orange, and the active nav underline runs aqua to
orange over the navy brand shadow. Article tags are square-cornered labels with
an accent keyline instead of pills. Section pages use type-only headers: the
decorative top-right icons sat in button-like circles and were removed.

The supporting brand palette (amber, sage, sky, plum, tomato) and the legacy
compatibility names are retuned rather than left on the old warm values, so
warning and info messages, the reading progress bar and old content stay in
step. The mobile OLED backgrounds stay `#000000` / `#0a0a0a`; their text and
link colours use the Wave Rider dark values.

## Readability checks

A rendered-text contrast audit covered fourteen pages in both themes, sampling
the background behind 2,180 text nodes (including the washed hero and Notes
surfaces). Every checked text/background pair clears WCAG AA (4.5:1 for normal
text, 3:1 for large text).

The audit also fixed a few low-contrast leftovers: the article-meta dots now
use the muted text token, and Prism comments and numbers were lightened in dark
mode. The theme-dependent Prism tokens now use `light-dark()` pairs, so syntax
highlighting follows the site's theme toggle instead of the OS preference
alone. Code blocks now sit on the dark `#122537` surface. Cover captions, which
sit partly over their image's drop shadow, now use the body text colour instead
of the muted one.
