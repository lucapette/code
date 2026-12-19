import fs from "node:fs";
import path from "node:path";
import Image from "@11ty/eleventy-img";

const COVERS_DIR = path.resolve("src/assets/covers");
const WIDTHS = [480, 960, 1440];

function buildSrcset(images) {
  return images.map((image) => `${image.url} ${image.width}w`).join(", ");
}

async function processCover(file) {
  const metadata = await Image(path.join(COVERS_DIR, file), {
    widths: WIDTHS,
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

export default async function () {
  if (!fs.existsSync(COVERS_DIR)) return {};

  const covers = {};
  const files = fs
    .readdirSync(COVERS_DIR)
    .filter((file) => file.endsWith(".jpg"));

  for (const file of files) {
    const slug = file.slice(0, -4);
    const entry = await processCover(file);
    if (entry) covers[slug] = entry;
  }

  return covers;
}
