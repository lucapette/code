import fs from "node:fs";
import path from "node:path";
import Image from "@11ty/eleventy-img";

const COVERS_DIR = path.resolve("src/assets/covers");

const VARIANTS = {
  wide: { widths: [480, 960, 1440, 2520] },
  tall: { widths: [96, 192, 480] },
  legacy: { widths: [480, 960, 1440] },
};

function buildSrcset(images) {
  return images.map((image) => `${image.url} ${image.width}w`).join(", ");
}

function parseCoverFile(file) {
  const match = file.match(/^(?<slug>.+?)(?:-(?<variant>wide|tall))?\.jpg$/);
  if (!match?.groups) return null;
  return { slug: match.groups.slug, variant: match.groups.variant ?? "legacy" };
}

async function processCover(file, variant) {
  const metadata = await Image(path.join(COVERS_DIR, file), {
    widths: VARIANTS[variant].widths,
    formats: ["webp", "jpeg"],
    outputDir: "./_site/img/covers/",
    urlPath: "/img/covers/",
  });

  const webp = metadata.webp ?? [];
  const jpeg = metadata.jpeg ?? [];
  const largestWebp = webp[webp.length - 1];
  const largestJpeg = jpeg[jpeg.length - 1];

  if (!largestWebp) return null;

  return {
    src: largestWebp.url,
    srcset: buildSrcset(webp),
    width: largestWebp.width,
    height: largestWebp.height,
    og: largestJpeg?.url ?? largestWebp.url,
  };
}

/**
 * Process each cover once per variant. `legacy` is the old single-file cover;
 * it fills whichever variant is missing so posts can migrate one at a time.
 */
export default async function () {
  if (!fs.existsSync(COVERS_DIR)) return {};

  const bySlug = new Map();
  const files = fs
    .readdirSync(COVERS_DIR)
    .filter((file) => file.endsWith(".jpg"));

  for (const file of files) {
    const parsed = parseCoverFile(file);
    if (!parsed) continue;

    const entry = await processCover(file, parsed.variant);
    if (!entry) continue;

    const variants = bySlug.get(parsed.slug) ?? {};
    variants[parsed.variant] = entry;
    bySlug.set(parsed.slug, variants);
  }

  const covers = {};
  for (const [slug, variants] of bySlug) {
    const fallback = variants.legacy ?? variants.wide ?? variants.tall;
    if (!fallback) continue;

    covers[slug] = {
      wide: variants.wide ?? variants.legacy ?? variants.tall ?? fallback,
      tall: variants.tall ?? variants.legacy ?? variants.wide ?? fallback,
      legacy: !variants.wide && !variants.tall,
    };
  }

  return covers;
}
