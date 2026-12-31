import type { DrawnPage, DrawnPageMissing } from "@agentjarvix/sdk/capability";
import { describe, expect, it, vi } from "vitest";
import { drawnWhenSparse, type DrawPage, sparsePageCharacters } from "../src/drawn-page.ts";
import { type PageReadResult, readableHtml } from "../src/public-page-reader.ts";
import { readablePages } from "./support/readable-pages.ts";

const address = "https://example.org/hours";

function browser(answer: DrawnPage | DrawnPageMissing)
{
  return vi.fn<DrawPage>().mockResolvedValue(answer);
}

describe("The copy of the page reader", () =>
{
  it.each(readablePages)("reads $name", ({ html, text, isSparse }) =>
  {
    expect(readableHtml(html)).toBe(text);
    expect(text.length < sparsePageCharacters).toBe(isSparse);
  });
});

describe("A page that comes almost empty", () =>
{
  const menu: PageReadResult = { text: "Menu", failure: null };

  it("is read again with a browser, which is told how much there was", async () =>
  {
    const drawPage = browser({ status: "DRAWN", text: "Open from 8 to 18" });
    expect(await drawnWhenSparse(menu, address, drawPage)).toEqual({
      text: "Open from 8 to 18",
      failure: null,
    });
    expect(drawPage.mock.calls).toEqual([[{ address, charactersBefore: 4 }]]);
  });

  it("stays as it was read when the browser does not say more", async () =>
  {
    expect(await drawnWhenSparse(menu, address, browser({ status: "DRAWN", text: "Home" }))).toEqual(menu);
  });

  it.each(["BUSY", "TIMEOUT", "DOWN", "REFUSED"] as const)(
    "stays as it was read when the browser gives no page: %s",
    async (status) =>
    {
      expect(await drawnWhenSparse(menu, address, browser({ status }))).toEqual(menu);
    },
  );
});

it("never asks a browser for a page that has text, or for one that could not be read", async () =>
{
  const reads: readonly PageReadResult[] = [
    { text: "y".repeat(sparsePageCharacters), failure: null },
    { text: "excerpt", failure: "HTTP_ERROR" },
    { text: "excerpt", failure: "TIMEOUT" },
  ];
  const drawPage = browser({ status: "DRAWN", text: "x".repeat(900) });
  for (const read of reads) expect(await drawnWhenSparse(read, address, drawPage)).toEqual(read);
  expect(drawPage).not.toHaveBeenCalled();
});
