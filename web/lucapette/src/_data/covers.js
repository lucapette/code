import fs from "node:fs";
import path from "node:path";
import Image from "@11ty/eleventy-img";

const COVERS_DIR = path.resolve("src/assets/covers");

function buildSrcset(images) {
  return images.map((image) => `${image.url} ${image.width}w`).join(", ");
}

/**
 * Process the hand-made covers once per build so templates can ask for one by
 * post slug instead of running the image pipeline from inside a filter.
 */
export default async function () {
  if (!fs.existsSync(COVERS_DIR)) return {};

  const covers = {};
  const files = fs
    .readdirSync(COVERS_DIR)
    .filter((file) => file.endsWith(".jpg"));

  for (const file of files) {
    const slug = path.basename(file, ".jpg");
    const metadata = await Image(path.join(COVERS_DIR, file), {
      widths: [480, 960, 1440],
      formats: ["webp", "jpeg"],
      outputDir: "./_site/img/covers/",
      urlPath: "/img/covers/",
    });

    const webp = metadata.webp ?? [];
    const jpeg = metadata.jpeg ?? [];
    const largestWebp = webp[webp.length - 1];
    const largestJpeg = jpeg[jpeg.length - 1];

    if (!largestWebp) continue;

    covers[slug] = {
      src: largestWebp.url,
      srcset: buildSrcset(webp),
      width: largestWebp.width,
      height: largestWebp.height,
      og: largestJpeg?.url ?? largestWebp.url,
    };
  }

  return covers;
}
