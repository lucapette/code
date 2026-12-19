interface Heading {
  level: number;
  id: string;
  title: string;
}

interface TocItem extends Heading {
  children: TocItem[];
}

interface PreparedArticle {
  body: string;
  tocHtml: string;
}

const HEADING_PATTERN = /<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>/gi;
const ID_ATTRIBUTE_PATTERN = /\bid=(?:"([^"]*)"|'([^']*)')/i;
const FOOTNOTES_HEADING_PATTERN =
  /\bclass=(?:"[^"]*\bfootnotes-title\b[^"]*"|'[^']*\bfootnotes-title\b[^']*')/i;

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([\da-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 10)),
    )
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function headingText(innerHtml: string): string {
  return decodeEntities(innerHtml.replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildTree(headings: Heading[]): TocItem[] {
  const roots: TocItem[] = [];
  const stack: TocItem[] = [];

  for (const heading of headings) {
    if (heading.level < 2 || heading.level > 4) continue;

    const item: TocItem = { ...heading, children: [] };
    while (stack.length && stack[stack.length - 1].level >= heading.level) {
      stack.pop();
    }

    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(item);
    else roots.push(item);
    stack.push(item);
  }

  return roots;
}

function renderList(items: TocItem[], depth = 0): string {
  const className = depth === 0 ? "article-toc-list" : "article-toc-sublist";
  const links = items
    .map((item) => {
      const id = escapeHtml(item.id);
      const title = escapeHtml(item.title);
      const children = item.children.length
        ? `\n${renderList(item.children, depth + 1)}`
        : "";

      return `<li class="article-toc-item">
  <a class="article-toc-link" href="#${id}" data-toc-target="${id}">${title}</a>${children}
</li>`;
    })
    .join("\n");

  return `<ol class="${className}">\n${links}\n</ol>`;
}

function renderToc(sections: TocItem[]): string {
  return `<div class="article-toc">
  <p class="article-toc-label">On this page</p>
  <nav class="article-toc-nav" aria-label="Table of contents">
${renderList(sections)}
  </nav>
</div>`;
}

/**
 * Add stable heading IDs, build the desktop table of contents, and leave the
 * rendered article body ready for the page layout.
 */
export function prepareArticleToc(
  content: string,
  slugify: (value: string) => string,
): PreparedArticle {
  const usedIds = new Set<string>();
  for (const match of content.matchAll(/\bid=(?:"([^"]+)"|'([^']+)')/g)) {
    usedIds.add(match[1] || match[2]);
  }

  const headings: Heading[] = [];
  const body = content.replace(
    HEADING_PATTERN,
    (heading, levelText: string, attributes: string, innerHtml: string) => {
      const level = Number(levelText);
      const existingId = attributes.match(ID_ATTRIBUTE_PATTERN);
      const title = headingText(innerHtml);
      let id = existingId?.[1] || existingId?.[2] || "";

      if (!id) {
        const base = slugify(title) || "section";
        id = base;
        let suffix = 2;
        while (usedIds.has(id)) id = `${base}-${suffix++}`;
      }
      usedIds.add(id);

      if (
        level >= 2 &&
        level <= 4 &&
        title &&
        !FOOTNOTES_HEADING_PATTERN.test(attributes)
      ) {
        headings.push({ level, id, title });
      }

      if (existingId) return heading;
      return heading.replace(/^<h([1-6])\b([^>]*)>/i, `<h$1$2 id="${id}">`);
    },
  );

  const sections = buildTree(headings);
  return {
    body,
    tocHtml: sections.length >= 2 ? renderToc(sections) : "",
  };
}
