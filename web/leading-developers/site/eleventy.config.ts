import fs from "node:fs";
import path from "node:path";
import MarkdownIt from "markdown-it";
import type { EleventyConfig } from "@11ty/eleventy";

const bookRoot = path.resolve(import.meta.dirname, "..");

const SITE_URL = "https://leading-developers.lucapette.me";
const SITE_TITLE = "Leading developers";
const SITE_SUBTITLE = "A common sense guide to engineering leadership";
const SITE_AUTHOR = "Luca Pette";
const BUY_URL = "https://gum.co/leading-developers";
const LANDING_URL = "https://lucapette.me/leading-developers/";

interface Section {
  title: string;
  url: string;
}

interface Chapter {
  title: string;
  url: string;
  sections: Section[];
}

interface PageLink {
  title: string;
  url: string;
}

interface BookPage {
  title: string;
  url: string;
  html: string;
  hasMermaid: boolean;
  chapterTitle: string;
  chapterUrl: string;
  sections: Section[];
  prev: PageLink | null;
  next: PageLink | null;
}

interface BookData {
  title: string;
  subtitle: string;
  author: string;
  buyUrl: string;
  landingUrl: string;
  siteUrl: string;
  chapters: Chapter[];
  pages: BookPage[];
  introduction: BookPage;
}

/** Slug used by mdBook for page paths, kept verbatim so old links still resolve. */
function pathSlug(title: string): string {
  return title.toLowerCase().split(" ").join("-");
}

/** Stable heading anchors, close to what mdBook generated. */
function headingSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

const md = new MarkdownIt({ html: true, linkify: true });

md.core.ruler.push("heading-anchors", (state) => {
  for (let index = 0; index < state.tokens.length; index += 1) {
    const token = state.tokens[index];
    if (token.type !== "heading_open") continue;
    const inline = state.tokens[index + 1];
    if (!inline || inline.type !== "inline") continue;
    token.attrSet("id", headingSlug(inline.content));
  }
});

function rewriteHref(href: string | null): string | null {
  if (!href) return null;
  const match = /^(\d)-([a-z-]+)\.md(?:#(.*))?$/.exec(href);
  if (!match) return null;
  const anchor = match[3] ? `#${match[3]}` : "";
  return `/${match[2]}.html${anchor}`;
}

md.renderer.rules.link_open = (tokens, index, options, _env, self) => {
  const href = tokens[index].attrGet("href");
  const rewritten = rewriteHref(href);
  if (rewritten) tokens[index].attrSet("href", rewritten);
  return self.renderToken(tokens, index, options);
};

const defaultFence = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, index, options, env, self) => {
  if (tokens[index].info.trim() === "mermaid") {
    return `<pre class="mermaid">${md.utils.escapeHtml(tokens[index].content)}</pre>`;
  }
  if (defaultFence) return defaultFence(tokens, index, options, env, self);
  return self.renderToken(tokens, index, options);
};

interface SourceFile {
  file: string;
  title: string;
  lines: string[];
}

function readSources(): SourceFile[] {
  return fs
    .readdirSync(bookRoot)
    .filter((file) => /^[0-7]-.+\.md$/.test(file))
    .sort()
    .map((file) => {
      const raw = fs.readFileSync(path.join(bookRoot, file), "utf8");
      const titleMatch = /^# (.+)$/m.exec(raw);
      if (!titleMatch) throw new Error(`Missing chapter title in ${file}`);
      return {
        file,
        title: titleMatch[1].trim(),
        lines: raw.split("\n"),
      };
    });
}

/** Drop the leading `# Title` heading, we render our own. */
function withoutTitle(lines: string[]): string[] {
  const copy = [...lines];
  const titleIndex = copy.findIndex((line) => /^# /.test(line));
  if (titleIndex !== -1) copy.splice(titleIndex, 1);
  return copy;
}

function splitSections(lines: string[]): {
  intro: string[];
  sections: { title: string; lines: string[] }[];
} {
  const intro: string[] = [];
  const sections: { title: string; lines: string[] }[] = [];
  let current: { title: string; lines: string[] } | null = null;

  for (const line of lines) {
    const heading = /^## (.+)$/.exec(line);
    if (heading) {
      if (current) sections.push(current);
      current = { title: heading[1].trim(), lines: [] };
      continue;
    }
    if (current) current.lines.push(line);
    else intro.push(line);
  }
  if (current) sections.push(current);

  return { intro, sections };
}

function render(lines: string[]): string {
  return md.render(lines.join("\n").trim());
}

function buildBook(): BookData {
  const sources = readSources();
  const chapters: Chapter[] = [];
  const pages: BookPage[] = [];

  for (const source of sources) {
    const slug = pathSlug(source.title);
    const chapterUrl = `/${slug}.html`;
    const isStandalone = /^[07]-/.test(source.file);
    const body = withoutTitle(source.lines);

    if (isStandalone) {
      const html = render(body);
      const page: BookPage = {
        title: source.title,
        url: chapterUrl,
        html,
        hasMermaid: html.includes('class="mermaid"'),
        chapterTitle: source.title,
        chapterUrl,
        sections: [],
        prev: null,
        next: null,
      };
      pages.push(page);
      chapters.push({ title: source.title, url: chapterUrl, sections: [] });
      continue;
    }

    const { intro, sections } = splitSections(body);
    const sectionLinks: Section[] = sections.map((section) => ({
      title: section.title,
      url: `/${slug}/${pathSlug(section.title)}.html`,
    }));

    const chapterHtml = render(intro);
    pages.push({
      title: source.title,
      url: chapterUrl,
      html: chapterHtml,
      hasMermaid: chapterHtml.includes('class="mermaid"'),
      chapterTitle: source.title,
      chapterUrl,
      sections: sectionLinks,
      prev: null,
      next: null,
    });
    chapters.push({
      title: source.title,
      url: chapterUrl,
      sections: sectionLinks,
    });

    sections.forEach((section, index) => {
      const html = render(section.lines);
      pages.push({
        title: section.title,
        url: sectionLinks[index].url,
        html,
        hasMermaid: html.includes('class="mermaid"'),
        chapterTitle: source.title,
        chapterUrl,
        sections: [],
        prev: null,
        next: null,
      });
    });
  }

  pages.forEach((page, index) => {
    const previous = pages[index - 1];
    const following = pages[index + 1];
    page.prev = previous ? { title: previous.title, url: previous.url } : null;
    page.next = following
      ? { title: following.title, url: following.url }
      : null;
  });

  const introduction = pages[0];
  if (!introduction) throw new Error("The book is empty");

  return {
    title: SITE_TITLE,
    subtitle: SITE_SUBTITLE,
    author: SITE_AUTHOR,
    buyUrl: BUY_URL,
    landingUrl: LANDING_URL,
    siteUrl: SITE_URL,
    chapters,
    pages,
    introduction,
  };
}

export default function (eleventyConfig: EleventyConfig) {
  eleventyConfig.addPassthroughCopy("./src/assets");

  eleventyConfig.addGlobalData("book", () => buildBook());

  eleventyConfig.addFilter("absoluteUrl", (url: string) => `${SITE_URL}${url}`);

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      layouts: "_layouts",
    },
    markdownTemplateEngine: "liquid",
    htmlTemplateEngine: "liquid",
  };
}
