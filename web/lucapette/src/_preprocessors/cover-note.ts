export function coverNote(
  data: { coverNote?: unknown },
  content: string,
): string {
  if (typeof data.coverNote !== "string" || !data.coverNote.trim()) {
    return content;
  }

  const note = data.coverNote.replace(/\s*\n\s*/g, " ").trim();
  return `${content}\n\n[^cover]\n\n[^cover]: ${note}\n`;
}
