import markdownItFootnote from "markdown-it-footnote";

import type { MarkdownIt, RendererRule } from "markdown-it";

function footnoteAnchor(label: string): string {
  return `-${label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;
}

export function configureFootnotes(md: MarkdownIt): void {
  md.use(markdownItFootnote);

  const numericAnchor: RendererRule = (tokens, idx, _options, env, _self) => {
    const id = tokens[idx].meta?.id;
    const n = Number((typeof id === "number" ? id : 0) + 1).toString();
    const prefix = typeof env?.docId === "string" ? `-${env.docId}-` : "";
    return prefix + n;
  };

  md.renderer.rules.footnote_anchor_name = (
    tokens,
    idx,
    options,
    env,
    self,
  ) => {
    const label = tokens[idx].meta?.label;
    if (typeof label === "string" && label) return footnoteAnchor(label);
    return numericAnchor(tokens, idx, options, env, self);
  };

  const defaultRef = md.renderer.rules.footnote_ref;
  md.renderer.rules.footnote_ref = (tokens, idx, options, env, self) => {
    // The cover note is linked from the caption under the hero, not inline.
    if (tokens[idx].meta?.label === "cover") return "";
    return defaultRef ? defaultRef(tokens, idx, options, env, self) : "";
  };

  md.renderer.rules.footnote_block_open = () =>
    '<hr class="footnotes-sep">\n' +
    '<section class="footnotes" aria-label="Notes">\n' +
    '<h2 class="footnotes-title">Notes</h2>\n' +
    '<ol class="footnotes-list">\n';
}
