import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const PAPER = "#fffdf8";
const GAP = 8;
const COVERS_DIR = path.resolve("src/assets/covers");
const WRITING_DIR = path.resolve("src/writing");
const YEARS = [2022, 2023, 2024, 2025];

const COVER = {
  width: 2520,
  height: 960,
  columns: 5,
  rows: 1,
  covers: 5,
  tile: { width: 500, height: 750 },
};

function selectEvenly<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;

  return Array.from({ length: count }, (_, index) => {
    return items[Math.floor((index * items.length) / count)];
  });
}

async function makeTile(
  file: string,
  width: number,
  height: number,
): Promise<Buffer> {
  return sharp(file)
    .resize(width, height, {
      fit: "contain",
      background: PAPER,
    })
    .png()
    .toBuffer();
}

async function montage(
  files: string[],
  {
    columns,
    rows,
    tile,
  }: { columns: number; rows: number; tile: { width: number; height: number } },
): Promise<Buffer> {
  const width = columns * tile.width + (columns - 1) * GAP;
  const height = rows * tile.height + (rows - 1) * GAP;
  const composites = [];

  for (let index = 0; index < files.length; index += 1) {
    composites.push({
      input: await makeTile(files[index], tile.width, tile.height),
      left: (index % columns) * (tile.width + GAP),
      top: Math.floor(index / columns) * (tile.height + GAP),
    });
  }

  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: PAPER,
    },
  })
    .composite(composites)
    .png()
    .toBuffer();
}

/** Pad the montage into the frame, cropping the sides if it is wider. */
async function fitCover(sheet: Buffer): Promise<Buffer> {
  const sheetWidth =
    COVER.columns * COVER.tile.width + (COVER.columns - 1) * GAP;
  const sheetHeight = COVER.rows * COVER.tile.height + (COVER.rows - 1) * GAP;
  const padY = Math.floor((COVER.height - sheetHeight) / 2);
  const cropX = Math.floor((sheetWidth - COVER.width) / 2);

  const padded = await sharp(sheet)
    .extend({
      top: padY,
      bottom: COVER.height - sheetHeight - padY,
      left: 0,
      right: 0,
      background: PAPER,
    })
    .png()
    .toBuffer();

  return sharp(padded)
    .extract({ left: cropX, top: 0, width: COVER.width, height: COVER.height })
    .png()
    .toBuffer();
}

async function buildYear(year: number): Promise<void> {
  const slug = `the-books-i-read-in-${year}`;
  const sourceDir = path.join(WRITING_DIR, slug);
  const files = (await fs.readdir(sourceDir))
    .filter((file) => file.endsWith(".jpg"))
    .sort()
    .map((file) => path.join(sourceDir, file));

  const cover = await fitCover(
    await montage(selectEvenly(files, COVER.covers), COVER),
  );
  await sharp(cover)
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(path.join(COVERS_DIR, `${slug}.jpg`));

  console.log(
    `${slug}: ${files.length} covers -> ${Math.min(files.length, COVER.covers)} covers`,
  );
}

async function main(): Promise<void> {
  await fs.mkdir(COVERS_DIR, { recursive: true });

  for (const year of YEARS) {
    await buildYear(year);
  }
}

await main();
