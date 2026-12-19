import syntaxHighlight from "@11ty/eleventy-plugin-syntaxhighlight";
import { IdAttributePlugin } from "@11ty/eleventy";
import { formatDate, dateToRfc3339 } from "./src/_filters/date.js";
import { asset } from "./src/_filters/asset.js";
import { prepareArticleToc } from "./src/_filters/article-toc.js";
import { slug } from "./src/_filters/slug.js";
import { wordCount } from "./src/_filters/words.js";
import { visualTheme, visualIcon, visualLabel } from "./src/_filters/visual.js";
import {
  writings,
  writingsByYear,
  favouriteWritings,
  relatedWritings,
} from "./src/_collections/writings.js";
import {
  notes,
  recentNotes,
  notesByCategory,
} from "./src/_collections/notes.js";
import { tagList, tagPosts } from "./src/_collections/tags.js";
import { redirects, redirectsFile } from "./src/_collections/redirects.js";
import { drafts } from "./src/_preprocessors/drafts.js";
import { coverNote } from "./src/_preprocessors/cover-note.js";
import { configureFootnotes } from "./src/_plugins/footnotes.js";
import type { MarkdownIt } from "markdown-it";
import { lucideShortcode } from "./src/_shortcodes/lucide.js";
import { messageShortcode } from "./src/_shortcodes/message.js";
import { inlineTocShortcode } from "./src/_shortcodes/inline-toc.js";
import { leadingDevelopersShortcode } from "./src/_shortcodes/leading-developers.js";
import { typestreamShortcode } from "./src/_shortcodes/typestream.js";
import { imageShortcode } from "./src/_shortcodes/image.js";
import { bookShortcode } from "./src/_shortcodes/book.js";
import {
  buildCss,
  buildJs,
  generateManifest,
  hasChanged,
  buildAll,
} from "./scripts/build.js";

import type { EleventyConfig } from "@11ty/eleventy";

export default function (eleventyConfig: EleventyConfig) {
  eleventyConfig.addPlugin(syntaxHighlight);
  eleventyConfig.addPlugin(IdAttributePlugin, {
    selector: "h1,h2,h3,h4,h5,h6",
  });

  eleventyConfig.addShortcode("lucide", lucideShortcode);
  eleventyConfig.addPairedShortcode("message", messageShortcode);
  eleventyConfig.addPairedShortcode("inlineToc", inlineTocShortcode);
  eleventyConfig.addShortcode("leaddevbook", leadingDevelopersShortcode);
  eleventyConfig.addShortcode("typestream", typestreamShortcode);
  eleventyConfig.addAsyncShortcode("image", imageShortcode);
  eleventyConfig.addPairedLiquidShortcode("book", bookShortcode);

  eleventyConfig.addGlobalData(
    "today",
    () => new Date().toISOString().split("T")[0],
  );

  eleventyConfig.addFilter("formatDate", formatDate);
  eleventyConfig.addFilter("dateToRfc3339", dateToRfc3339);
  eleventyConfig.addFilter("asset", asset);
  // Reuse Eleventy's default slugify filter so generated TOC anchors match the
  // IDs assigned by IdAttributePlugin.
  const slugify = (
    eleventyConfig as unknown as {
      getFilter: (name: string) => (value: string) => string;
    }
  ).getFilter("slugify");
  eleventyConfig.addFilter("prepareArticleToc", (content: string) =>
    prepareArticleToc(content, slugify),
  );
  eleventyConfig.addFilter("slug", slug);
  eleventyConfig.addFilter("redirectsFile", redirectsFile);
  eleventyConfig.addFilter("wordCount", wordCount);
  eleventyConfig.addFilter("visualTheme", visualTheme);
  eleventyConfig.addFilter("visualIcon", visualIcon);
  eleventyConfig.addFilter("visualLabel", visualLabel);

  eleventyConfig.addPreprocessor("drafts", "md,liquid", drafts);
  eleventyConfig.addPreprocessor("coverNote", "md", coverNote);

  eleventyConfig.amendLibrary<MarkdownIt>("md", configureFootnotes);

  eleventyConfig.addPassthroughCopy("./src/assets/img");
  eleventyConfig.addPassthroughCopy("./src/assets/fonts");
  eleventyConfig.addPassthroughCopy("./src/assets/notes/reading");

  eleventyConfig.addWatchTarget("./src/assets/css/");
  eleventyConfig.addWatchTarget("./src/assets/js/");

  let isFirstBuild = true;

  eleventyConfig.on("eleventy.before", async () => {
    const isProd = process.env.NODE_ENV === "production";
    if (isProd || isFirstBuild) {
      await buildAll();
      isFirstBuild = false;
    }
  });

  eleventyConfig.on("eleventy.beforeWatch", async (changedFiles: unknown) => {
    const files = changedFiles as string[] | undefined;
    if (hasChanged(files, "css")) {
      await buildCss();
    }
    if (hasChanged(files, "js")) {
      await buildJs();
    }
    generateManifest();
  });

  eleventyConfig.addCollection("writings", writings);
  eleventyConfig.addCollection("writingsByYear", writingsByYear);
  eleventyConfig.addCollection("favouriteWritings", favouriteWritings);
  eleventyConfig.addCollection("relatedWritings", relatedWritings);
  eleventyConfig.addCollection("notes", notes);
  eleventyConfig.addCollection("recentNotes", recentNotes);
  eleventyConfig.addCollection("notesByCategory", notesByCategory);
  eleventyConfig.addCollection("tagList", tagList);
  eleventyConfig.addCollection("tagPosts", tagPosts);
  eleventyConfig.addCollection("redirects", redirects);

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      layouts: "_layouts",
    },
    markdownTemplateEngine: "liquid",
    htmlTemplateEngine: "liquid",
    liquidOptions: {
      dynamicPartials: true,
    },
  };
}
