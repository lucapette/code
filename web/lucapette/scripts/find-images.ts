import fs from "node:fs/promises";
import path from "node:path";

type SourceName = "met" | "artic" | "cleveland";

interface Candidate {
  source: SourceName;
  id: string;
  title: string;
  artist: string;
  date: string;
  medium: string;
  license: string;
  pageUrl: string;
  imageUrl: string;
  thumbnailUrl: string;
  localThumbnail: string | null;
}

interface Options {
  query: string;
  sources: SourceName[];
  limit: number;
  outDir: string;
}

interface MetSearch {
  objectIDs?: number[] | null;
}

interface MetObject {
  objectID?: number;
  title?: string;
  artistDisplayName?: string;
  objectDate?: string;
  medium?: string;
  isPublicDomain?: boolean;
  primaryImage?: string;
  primaryImageSmall?: string;
  objectURL?: string;
}

interface AicResponse {
  data?: Array<{
    id?: number;
    title?: string;
    image_id?: string | null;
    artist_display?: string;
    date_display?: string;
    medium_display?: string;
    is_public_domain?: boolean;
  }>;
}

interface CmaResponse {
  data?: Array<{
    id?: number;
    accession_number?: string;
    title?: string;
    creators?: Array<{ description?: string }>;
    creation_date?: string;
    technique?: string;
    share_license_status?: string;
    url?: string;
    images?: {
      web?: { url?: string };
      print?: { url?: string };
    };
  }>;
}

const SOURCES: SourceName[] = ["met", "artic", "cleveland"];
const SOURCE_LABELS: Record<SourceName, string> = {
  met: "The Met",
  artic: "Art Institute of Chicago",
  cleveland: "Cleveland Museum of Art",
};
const USER_AGENT = "lucapette-me-image-research (+https://lucapette.me)";
const AIC_USER_AGENT = "lucapette-me-image-research (https://lucapette.me)";
const REQUEST_HEADERS = {
  "User-Agent": USER_AGENT,
  "AIC-User-Agent": AIC_USER_AGENT,
};
const TIMEOUT_MS = 20_000;

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "query"
  );
}

function text(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function parseArgs(argv: string[]): Options {
  let query = "";
  let sourceArg = "all";
  let limit = 8;
  let outDir: string | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = argv[index + 1];
    if (arg === "--q" || arg === "--query") {
      if (!value) throw new Error("--q needs a query");
      query = value;
      index += 1;
    } else if (arg === "--source") {
      if (!value) throw new Error("--source needs a value");
      sourceArg = value;
      index += 1;
    } else if (arg === "--limit") {
      if (!value) throw new Error("--limit needs a number");
      limit = Number.parseInt(value, 10);
      index += 1;
    } else if (arg === "--out") {
      if (!value) throw new Error("--out needs a directory");
      outDir = value;
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!query) {
    throw new Error(
      'Usage: npm run images:find -- --q "writing master" [--source met,artic,cleveland] [--limit 8] [--out DIR]',
    );
  }
  if (!Number.isFinite(limit) || limit < 1) {
    throw new Error("--limit must be a positive integer");
  }
  limit = Math.min(limit, 20);

  const sources =
    sourceArg === "all"
      ? SOURCES
      : sourceArg
          .split(",")
          .map((source) => source.trim())
          .filter(Boolean);
  const unknown = sources.filter(
    (source) => !SOURCES.includes(source as SourceName),
  );
  if (unknown.length > 0) {
    throw new Error(
      `Unknown source(s): ${unknown.join(", ")}. Use: ${SOURCES.join(", ")}, or all`,
    );
  }

  return {
    query,
    sources: sources as SourceName[],
    limit,
    outDir: path.resolve(
      outDir ?? path.join(".image-candidates", slugify(query)),
    ),
  };
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { ...REQUEST_HEADERS, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} for ${url}`);
  }
  return (await response.json()) as T;
}

async function searchMet(query: string, limit: number): Promise<Candidate[]> {
  const params = new URLSearchParams({
    q: query,
    hasImages: "true",
    limit: String(Math.min(limit * 2, 40)),
  });
  const search = await getJson<MetSearch>(
    `https://collectionapi.metmuseum.org/public/collection/v1.1/search?${params}`,
  );
  const ids = (search.objectIDs ?? []).slice(0, limit * 2);
  const candidates: Candidate[] = [];

  for (const id of ids) {
    if (candidates.length >= limit) break;
    const object = await getJson<MetObject>(
      `https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`,
    );
    if (!object.isPublicDomain) continue;
    const imageUrl =
      text(object.primaryImage) || text(object.primaryImageSmall);
    if (!imageUrl) continue;
    candidates.push({
      source: "met",
      id: String(object.objectID ?? id),
      title: text(object.title),
      artist: text(object.artistDisplayName),
      date: text(object.objectDate),
      medium: text(object.medium),
      license: "CC0",
      pageUrl:
        text(object.objectURL) ||
        `https://www.metmuseum.org/art/collection/search/${id}`,
      imageUrl,
      thumbnailUrl: text(object.primaryImageSmall) || imageUrl,
      localThumbnail: null,
    });
  }

  return candidates;
}

async function searchArtic(query: string, limit: number): Promise<Candidate[]> {
  const params = new URLSearchParams({
    q: query,
    limit: String(Math.min(limit * 2, 40)),
    fields:
      "id,title,image_id,artist_display,date_display,medium_display,is_public_domain",
  });
  const response = await getJson<AicResponse>(
    `https://api.artic.edu/api/v1/artworks/search?${params}`,
  );
  const candidates: Candidate[] = [];

  for (const item of response.data ?? []) {
    if (candidates.length >= limit) break;
    if (!item.is_public_domain || !item.image_id || !item.id) continue;
    candidates.push({
      source: "artic",
      id: String(item.id),
      title: text(item.title),
      artist: text(item.artist_display),
      date: text(item.date_display),
      medium: text(item.medium_display),
      license: "CC0",
      pageUrl: `https://www.artic.edu/artworks/${item.id}`,
      imageUrl: `https://www.artic.edu/iiif/2/${item.image_id}/full/full/0/default.jpg`,
      thumbnailUrl: `https://www.artic.edu/iiif/2/${item.image_id}/full/400,/0/default.jpg`,
      localThumbnail: null,
    });
  }

  return candidates;
}

async function searchCleveland(
  query: string,
  limit: number,
): Promise<Candidate[]> {
  const params = new URLSearchParams({
    q: query,
    cc0: "1",
    has_image: "1",
    limit: String(Math.min(limit * 2, 40)),
  });
  const response = await getJson<CmaResponse>(
    `https://openaccess-api.clevelandart.org/api/artworks/?${params}`,
  );
  const candidates: Candidate[] = [];

  for (const item of response.data ?? []) {
    if (candidates.length >= limit) break;
    if (item.share_license_status !== "CC0" || !item.id) continue;
    const imageUrl =
      text(item.images?.print?.url) || text(item.images?.web?.url);
    if (!imageUrl) continue;
    const creators = (item.creators ?? [])
      .map((creator) => text(creator.description))
      .filter(Boolean)
      .join(", ");
    candidates.push({
      source: "cleveland",
      id: String(item.id),
      title: text(item.title),
      artist: creators,
      date: text(item.creation_date),
      medium: text(item.technique),
      license: "CC0",
      pageUrl:
        text(item.url) ||
        `https://www.clevelandart.org/art/${item.accession_number ?? item.id}`,
      imageUrl,
      thumbnailUrl: text(item.images?.web?.url) || imageUrl,
      localThumbnail: null,
    });
  }

  return candidates;
}

async function downloadThumbnail(
  candidate: Candidate,
  outDir: string,
): Promise<string | null> {
  const filename = `${candidate.source}-${candidate.id}.jpg`;
  try {
    const response = await fetch(candidate.thumbnailUrl, {
      headers: REQUEST_HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }
    const type = response.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) {
      throw new Error(`unexpected content type ${type}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    await fs.writeFile(path.join(outDir, filename), buffer);
    return filename;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `Could not download ${candidate.source}:${candidate.id}: ${message}`,
    );
    return null;
  }
}

function escapeHtml(value: string): string {
  const replacements: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (char) => replacements[char] ?? char);
}

function renderContactSheet(
  query: string,
  sources: SourceName[],
  candidates: Candidate[],
): string {
  const sourceLabels = sources
    .map((source) => SOURCE_LABELS[source])
    .join(", ");
  const cards = candidates
    .map((candidate, index) => {
      const id = `${candidate.source}:${candidate.id}`;
      const line = `${id} — ${candidate.title || "Untitled"} (${candidate.artist || "Unknown maker"}, ${candidate.date || "n.d."})`;
      const thumbnail = candidate.localThumbnail ?? candidate.thumbnailUrl;
      const number = String(index + 1).padStart(2, "0");
      return `
        <article class="card">
          <div class="topline">
            <span class="number">${number}</span>
            <label class="pick">
              <input type="checkbox" data-line="${escapeHtml(line)}">
              <span>shortlist</span>
            </label>
          </div>
          <a class="image" href="${escapeHtml(candidate.pageUrl)}" target="_blank" rel="noreferrer">
            <img src="${escapeHtml(thumbnail)}" alt="${escapeHtml(candidate.title || "image candidate")}" loading="lazy">
          </a>
          <div class="meta">
            <p class="badge">${escapeHtml(SOURCE_LABELS[candidate.source])} · ${escapeHtml(candidate.license)}</p>
            <h2><a href="${escapeHtml(candidate.pageUrl)}" target="_blank" rel="noreferrer">${escapeHtml(candidate.title || "Untitled")}</a></h2>
            <p class="artist">${escapeHtml(candidate.artist || "Unknown maker")}${candidate.date ? ` · ${escapeHtml(candidate.date)}` : ""}</p>
            <p class="medium">${escapeHtml(candidate.medium || "")}</p>
            <p class="id">${escapeHtml(id)}</p>
          </div>
        </article>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:,">
  <title>Image candidates — ${escapeHtml(query)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 2rem 2rem 7rem;
      background: #fffdf8;
      color: #232830;
      font-family: "Iowan Old Style", "Palatino Linotype", Charter, Georgia, serif;
      line-height: 1.45;
    }
    header { max-width: 80rem; margin: 0 auto 1.5rem; }
    h1 { margin: 0 0 0.25rem; font-size: 1.6rem; font-weight: 400; }
    header p { margin: 0; color: #5b6470; font-size: 0.9rem; }
    .grid {
      max-width: 80rem;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
      gap: 1.25rem;
    }
    .card {
      display: flex;
      flex-direction: column;
      border: 1px solid #e7e1d6;
      border-radius: 8px;
      overflow: hidden;
      background: #fff;
    }
    .topline {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 0.75rem;
      border-bottom: 1px solid #eee8dd;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 0.75rem;
      color: #5b6470;
    }
    .number { font-variant-numeric: tabular-nums; }
    .pick { display: inline-flex; gap: 0.35rem; align-items: center; cursor: pointer; }
    .image {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 13rem;
      padding: 0.5rem;
      background: #f6f1e8;
    }
    .image img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .meta { padding: 0.65rem 0.75rem 0.8rem; }
    .badge {
      margin: 0 0 0.35rem;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 0.7rem;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      color: #5b6470;
    }
    h2 { margin: 0 0 0.3rem; font-size: 0.98rem; font-weight: 400; line-height: 1.3; }
    h2 a { color: inherit; text-decoration: none; }
    h2 a:hover { text-decoration: underline; }
    .artist, .medium, .id { margin: 0.2rem 0 0; font-size: 0.82rem; color: #4b5563; }
    .id {
      margin-top: 0.45rem;
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
      font-size: 0.72rem;
      color: #6b7280;
    }
    .tray {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      padding: 0.75rem 2rem;
      background: #fffdf8;
      border-top: 1px solid #e7e1d6;
      box-shadow: 0 -6px 18px rgb(35 40 48 / 8%);
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 0.75rem;
      align-items: end;
    }
    .tray label {
      display: block;
      margin-bottom: 0.25rem;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 0.75rem;
      color: #5b6470;
    }
    textarea {
      width: 100%;
      height: 3.2rem;
      resize: none;
      padding: 0.35rem 0.5rem;
      border: 1px solid #d8d1c4;
      border-radius: 4px;
      background: #fff;
      color: #232830;
      font-family: ui-monospace, "SF Mono", Menlo, monospace;
      font-size: 0.75rem;
    }
    button {
      height: 2.25rem;
      padding: 0 0.9rem;
      border: 1px solid #232830;
      border-radius: 4px;
      background: #232830;
      color: #fffdf8;
      font: inherit;
      font-size: 0.85rem;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <header>
    <h1>Image candidates: “${escapeHtml(query)}”</h1>
    <p>${candidates.length} works from ${escapeHtml(sourceLabels)} · public domain / CC0 only · tick 3–5 to shortlist · confirm rights on the object page before use.</p>
  </header>
  <main class="grid">
    ${cards}
  </main>
  <div class="tray">
    <div>
      <label for="shortlist">Shortlist — paste into your notes</label>
      <textarea id="shortlist" readonly></textarea>
    </div>
    <button id="copy" type="button">Copy shortlist</button>
  </div>
  <script>
    const boxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
    const output = document.getElementById('shortlist');
    const update = () => {
      output.value = boxes.filter((box) => box.checked).map((box) => box.dataset.line).join('\\n');
    };
    boxes.forEach((box) => box.addEventListener('change', update));
    document.getElementById('copy').addEventListener('click', async () => {
      if (!output.value) return;
      try {
        await navigator.clipboard.writeText(output.value);
      } catch {
        output.select();
        document.execCommand('copy');
      }
      const button = document.getElementById('copy');
      const label = button.textContent;
      button.textContent = 'Copied';
      setTimeout(() => { button.textContent = label; }, 1200);
    });
  </script>
</body>
</html>
`;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  await fs.mkdir(options.outDir, { recursive: true });

  const searchers: Record<
    SourceName,
    (query: string, limit: number) => Promise<Candidate[]>
  > = {
    met: searchMet,
    artic: searchArtic,
    cleveland: searchCleveland,
  };

  const results = await Promise.allSettled(
    options.sources.map(async (source) => {
      const candidates = await searchers[source](options.query, options.limit);
      return { source, candidates };
    }),
  );

  const candidates: Candidate[] = [];
  const counts: string[] = [];
  for (const result of results) {
    if (result.status === "rejected") {
      const message =
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason);
      console.warn(`Search failed: ${message}`);
      continue;
    }
    counts.push(`${result.value.source} ${result.value.candidates.length}`);
    candidates.push(...result.value.candidates);
  }

  if (candidates.length === 0) {
    console.error(`No public-domain candidates found for "${options.query}"`);
    process.exitCode = 1;
    return;
  }

  for (const candidate of candidates) {
    candidate.localThumbnail = await downloadThumbnail(
      candidate,
      options.outDir,
    );
  }

  const metadata = {
    query: options.query,
    generatedAt: new Date().toISOString(),
    sources: options.sources,
    candidates,
  };
  await fs.writeFile(
    path.join(options.outDir, "candidates.json"),
    `${JSON.stringify(metadata, null, 2)}\n`,
  );
  await fs.writeFile(
    path.join(options.outDir, "contact-sheet.html"),
    renderContactSheet(options.query, options.sources, candidates),
  );

  console.log(
    `Found ${candidates.length} candidates for "${options.query}" (${counts.join(", ")})`,
  );
  console.log(
    `Contact sheet: ${path.join(options.outDir, "contact-sheet.html")}`,
  );
  console.log(`Metadata:      ${path.join(options.outDir, "candidates.json")}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
