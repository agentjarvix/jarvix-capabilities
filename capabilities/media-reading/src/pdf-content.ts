/** A conversion needs document text or table cells beyond its headings and metadata. */
export function hasPdfContent(markdown: string): boolean
{
  const lines = markdown
    .replace(/<!--[\s\S]*?-->/gu, "")
    .replace(/!\[[^\]\n]*\]\([^\n]*?\)/gu, "")
    .split(/\r?\n/u);
  let inMetadata = false;
  for (const [index, line] of lines.entries())
  {
    const heading = /^\s{0,3}#{1,6}\s+(.+)$/u.exec(line)?.[1];
    const setextHeading = /^\s{0,3}(?:=+|-+)\s*$/u.test(lines[index + 1] ?? "");
    if (heading !== undefined || (line.trim() !== "" && setextHeading))
    {
      inMetadata = /^metadata\s*#*$/iu.test((heading ?? line).trim());
      continue;
    }
    if (!inMetadata && /[\p{L}\p{N}]/u.test(line)) return true;
  }
  return false;
}
