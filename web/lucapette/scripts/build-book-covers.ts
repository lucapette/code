import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const PAPER = "#f7f3eb";
const GAP = 8;
const COVERS_DIR = path.resolve("src/assets/covers");
const WRITING_DIR = path.resolve("src/writing");
const YEARS = [2022, 2023, 2024, 2025];

const WIDE = {
  width: 2520,
  height: 960,
  columns: 5,
  rows: 1,
  covers: 5,
  tile: { width: 500, height: 750 },
};

const TALL = {
  width: 1000,
  height: 1500,
  columns: 5,
  rows: 5,
  covers: 25,
  tile: { width: 300, height: 450 },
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
async function fitWide(sheet: Buffer): Promise<Buffer> {
  const sheetWidth = WIDE.columns * WIDE.tile.width + (WIDE.columns - 1) * GAP;
  const sheetHeight = WIDE.rows * WIDE.tile.height + (WIDE.rows - 1) * GAP;
  const padY = Math.floor((WIDE.height - sheetHeight) / 2);
  const cropX = Math.floor((sheetWidth - WIDE.width) / 2);

  const padded = await sharp(sheet)
    .extend({
      top: padY,
      bottom: WIDE.height - sheetHeight - padY,
      left: 0,
      right: 0,
      background: PAPER,
    })
    .png()
    .toBuffer();

  return sharp(padded)
    .extract({ left: cropX, top: 0, width: WIDE.width, height: WIDE.height })
    .png()
    .toBuffer();
}

/** Letterbox the montage inside the frame, preserving every cover. */
async function fitTall(sheet: Buffer): Promise<Buffer> {
  return sharp(sheet)
    .resize(TALL.width, TALL.height, { fit: "contain", background: PAPER })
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

  const wide = await fitWide(
    await montage(selectEvenly(files, WIDE.covers), WIDE),
  );
  await sharp(wide)
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(path.join(COVERS_DIR, `${slug}-wide.jpg`));

  const tall = await fitTall(
    await montage(selectEvenly(files, TALL.covers), TALL),
  );
  await sharp(tall)
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(path.join(COVERS_DIR, `${slug}-tall.jpg`));

  console.log(
    `${slug}: ${files.length} covers -> wide ${Math.min(files.length, WIDE.covers)}, tall ${Math.min(files.length, TALL.covers)}`,
  );
}

async function main(): Promise<void> {
  await fs.mkdir(COVERS_DIR, { recursive: true });

  for (const year of YEARS) {
    await buildYear(year);
  }
}

await main();
