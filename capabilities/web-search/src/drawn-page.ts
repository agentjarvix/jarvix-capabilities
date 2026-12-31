import type { ReadDrawnPage } from "@agentjarvix/sdk/capability";
import type { PageReadResult } from "./public-page-reader.ts";

/** A page read well with fewer characters than this came almost empty: its content is drawn by script. */
export const sparsePageCharacters = 200;

/** Reads a page with a real browser, for the run in progress. */
export type DrawPage = (page: Parameters<ReadDrawnPage>[0]) => ReturnType<ReadDrawnPage>;

/**
 * The page as it was read, or as a browser drew it when it came almost empty and the drawn one says more. A page that
 * could not be read is left as it is: the browser never works around a block.
 */
export async function drawnWhenSparse(
  read: PageReadResult,
  address: string,
  drawPage: DrawPage,
): Promise<PageReadResult>
{
  const charactersBefore = read.text.length;
  if (read.failure !== null || charactersBefore >= sparsePageCharacters) return read;
  const drawn = await drawPage({ address, charactersBefore });
  return drawn.status === "DRAWN" && drawn.text.length > charactersBefore
    ? { text: drawn.text, failure: null }
    : read;
}
