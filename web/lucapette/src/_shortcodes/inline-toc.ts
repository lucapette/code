import markdownIt from "markdown-it";

const md = markdownIt({
  html: true,
  breaks: false,
  linkify: true,
});

export function inlineTocShortcode(content: string): string {
  return `<nav class="article-inline-toc" aria-label="Table of contents">
${md.render(content)}
</nav>`;
}
