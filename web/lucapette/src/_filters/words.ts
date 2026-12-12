const WORD_FORMAT = new Intl.NumberFormat("en-US");

function plainText(content: string): string {
  return content
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-zA-Z#0-9]+;/g, " ")
    .replace(/[#>*_~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(content: string): number {
  return plainText(content).split(" ").filter(Boolean).length;
}

/**
 * Count the words in an article and return a display-ready label, because
 * people read at very different speeds.
 */
export function wordCount(content: string | undefined): string {
  if (!content) return "";

  const words = countWords(content);
  if (words === 0) return "";

  const label = words === 1 ? "word" : "words";
  return `${WORD_FORMAT.format(words)} ${label}`;
}
